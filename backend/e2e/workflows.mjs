import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { chromium } from "playwright-core";
import express from "express";
import mongoose from "mongoose";
import axios from "axios";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { fileURLToPath } from "node:url";
import { cloudinary } from "../src/utils/cloudinary.js";
import { Writable } from "node:stream";
import { reminders } from "../src/services/mail.js";
import app from "../src/app.js";

// Surface the failing test location even when Actions logs require sign-in.
if (process.env.GITHUB_ACTIONS === "true") {
    process.on("uncaughtExceptionMonitor", error => {
        const line = error.stack?.match(/workflows\.mjs:(\d+)/)?.[1] || 1;
        const kind = String(error.name).replace(/[^a-zA-Z.]/g, "");
        console.log(`::error file=backend/e2e/workflows.mjs,line=${line}::E2E ${kind} at line ${line}`);
    });
}
import { generateRepeats } from "../src/services/repeat.js";

Object.assign(process.env, {
    NODE_ENV: "test", JWT_SECRET: randomUUID(), REFRESH_TOKEN_SECRET: randomUUID(),
    MAIL_PROVIDER: "resend", MAIL_FROM: "test@example.invalid", RESEND_API_KEY: "fake", AI_SERVICE_URL: "", AI_CHAT_ENDPOINT: "", AI_API_KEY: ""
});
const assets = new Set();
cloudinary.config({ cloud_name: "test", api_key: "test", api_secret: "test" });
cloudinary.uploader.upload_stream = (options, done) => new Writable({
    write(_, encoding, callback) { callback(); },
    final(callback) {
        const id = randomUUID();
        assets.add(id);
        done(null, { public_id: id, secure_url: "https://example.invalid/" + id, resource_type: "image" });
        callback();
    }
});
cloudinary.uploader.destroy = async id => ({ result: assets.delete(id) ? "ok" : "not found" });
const messages = [];
axios.post = async (url, body) => {
    if (url === "https://example.invalid/chat") {
        assert.ok(body.messages[1].content.includes("Review launch"));
        return { data: { choices: [{ message: { content: "Test summary" } }] } };
    }
    assert.equal(url, "https://api.resend.com/emails");
    messages.push(body.text);
    return { data: {} };
};
const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
let browser, server;
try {
    await mongoose.connect(db.getUri());
    await Promise.all(Object.values(mongoose.models).map(model => model.init()));
    const dist = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
    app.use(express.static(dist));
    app.get("/{*path}", (_, res) => res.sendFile(dist + "index.html"));
    server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    const baseURL = "http://127.0.0.1:" + server.address().port;
    process.env.FRONTEND_URL = baseURL;
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const first = await browser.newContext({ baseURL });
    const second = await browser.newContext({ baseURL });
    async function call(ctx, method, path, data, status) {
        const r = await ctx.request.fetch("/api/" + path, { method, data });
        assert.ok(status ? r.status() === status : r.ok(), method + " " + path + " " + r.status() + " " + (r.ok() ? "" : await r.text()));
        return r.headers()["content-type"]?.includes("json") ? r.json() : null;
    }
    async function signup(ctx, name) {
        const data = { email: name + "@example.invalid", name, username: name, password: randomUUID() };
        await call(ctx, "POST", "auth/register", data, 202);
        const otp = messages.pop().match(/\d{6}/)[0];
        await call(ctx, "POST", "auth/register", { ...data, otp }, 201);
        return (await call(ctx, "POST", "auth/login", data)).data.user;
    }
    const owner = await signup(first,"leader");
    const member = await signup(second,"partner");
    const project = (await call(first, "POST", "projects", { name: "Release", startDate: "2026-12-14" })).data;
    const path = "projects/" + project._id;
    await call(first, "POST", path + "/members", { identifier: member.email, role: "MEMBER" });
    await call(second, "GET", path, undefined, 403);
    const [decline] = await call(second, "GET", "workspace/invitations");
    await call(second, "POST", "workspace/invitations/" + decline._id + "/decline");
    assert.equal((await call(first,"GET","workspace/" + project._id + "/pending")).length, 0);
    await call(first, "POST", path + "/members", { identifier: member.username, role: "VIEWER" });
    const [invite] = await call(second, "GET", "workspace/invitations");
    await call(second, "POST", "workspace/invitations/" + invite._id + "/accept");
    await call(second, "GET", path);
    await call(second, "POST", path + "/tasks", { title: "No access" }, 403);
    await call(first, "PATCH", path + "/members/" + member._id, { role: "ADMIN" });
    await call(second, "PATCH", path, { description: "Admin edit" });
    await call(second, "DELETE", path, undefined, 403);
    await call(first, "PATCH", path + "/members/" + member._id, { role: "MEMBER" });
    await call(second, "POST", "workspace/" + project._id + "/transfer/" + owner._id, {}, 403);
    const question = { projectId: project._id, message: "Create task: Check layout" };
    assert.equal((await call(first,"POST","agent/chat",question)).data.mode, "draft");
    assert.equal((await call(first,"GET","projects/dashboard")).count, 0);
    const task = (await call(first, "POST", path + "/tasks", { title: "Review launch", assignedTo: member._id })).data;
    await call(first, "PATCH", task._id, { dueDate: new Date(Date.now() + 3600000).toISOString() });
    const before = messages.length;
    await reminders();
    await reminders();
    assert.equal(messages.length, before + 1);
    const file = { name: "test.png", mimeType: "image/png", buffer: Buffer.from("mock") };
    const attachment = await first.request.post("/api/" + path + "/files", { multipart: { taskId: task._id, file } });
    assert.equal(attachment.status(), 201);
    assert.equal((await attachment.json()).data.task, task._id);
    assert.equal((await second.request.post("/api/" + path + "/files", { multipart: { file } })).status(),403);
    assert.ok((await first.request.post("/api/auth/avatar", { multipart: { file } })).ok());
    assert.equal(assets.size, 2);
    process.env.AI_CHAT_ENDPOINT = "https://example.invalid/chat";
    const ai = await call(first, "POST", "agent/chat", { projectId: project._id, message: "Summary" });
    assert.equal(ai.data.reply, "Test summary");
    process.env.AI_CHAT_ENDPOINT = "";
    await call(second, "PATCH", task._id, { status: "IN_REVIEW", checklist: [{label:"Inspect",done:true}] });
    await call(second, "POST", "workspace/tasks/" + task._id + "/comments", { text: "@leader Ready" });
    const feed = await call(first, "GET", "workspace/feed");
    assert.ok(feed.some(row => row.unread && row.mentions.includes("leader")));
    await call(first, "POST", "workspace/read", { ids: feed.map(i => i._id) });
    assert.ok((await call(first, "GET", "workspace/feed")).every(i => !i.unread));
    assert.equal((await call(first,"GET","projects/dashboard")).count, 1);
    console.log("Accounts, verification, membership, tasks, comments, inbox and dashboard passed");
    const page = await first.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(6000);
    for (const route of ["dashboard","projects",path,"members","inbox","settings","ai","tasks"]) {
        await page.goto("/" + route);
        await page.waitForLoadState("networkidle");
        assert.deepEqual(errors, [], route);
        assert.ok((await page.locator("body").innerText()).length > 30, route);
    }
    await page.getByRole("button", { name: "Filters", exact:true }).click();
    await page.getByLabel("Deadline", { exact:true }).waitFor();
    await page.getByRole("button", { name: "Hide filters" }).click();
    await page.getByText("Board view", { exact:true }).click();
    await page.getByLabel("Move Review launch").selectOption("COMPLETED");
    await page.waitForLoadState("networkidle");
    assert.equal((await call(first,"GET","projects/dashboard")).completed, 1);
    await page.setViewportSize({ width:390,height:844 });
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.getByText("Checklist & comments").first().click();
    await page.getByText("@leader Ready").first().waitFor();
    assert.deepEqual(errors, []);
    console.log("Desktop routes, board changes, mobile checklist and comments passed");
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.goto("/projects");
    await page.getByRole("button", { name: "New Project" }).click();
    await page.locator('input[name="name"]').fill("Prototype");
    await page.locator('input[name="startDate"]').fill("2027-01-15");
    await page.locator('input[name="endDate"]').fill("2027-01-25");
    await page.getByRole("button",{ name: "Create project" }).click();
    await page.locator(".project-card").getByText("Prototype", { exact: true }).waitFor();
    await page.getByLabel("Search projects").fill("Prototype");
    assert.equal(await page.locator(".project-card").count(), 1);
    await page.locator(".project-card").getByText("Prototype", { exact: true }).click();
    const sections = page.getByRole("navigation", { name: "Project sections" });
    await sections.getByRole("button", { name:"Team" }).click();
    await page.getByText("Team access", { exact:true }).click();
    await sections.getByRole("button", { name:"Overview" }).click();
    await page.getByText("Manage project").click();
    await page.locator('.project-edit select[name="status"]').selectOption("ARCHIVED");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.waitForLoadState("networkidle");
    await page.goto("/projects");
    await page.getByLabel("Project status").selectOption("ARCHIVED");
    await page.locator(".project-card").getByText("Prototype", { exact: true }).waitFor();
    await page.goto("/tasks?projectId=" + project._id);
    await page.getByRole("button", { name: "New Task" }).click();
    await page.locator('input[name="title"]').fill("Browser task");
    await page.locator('#task-status').selectOption("IN_PROGRESS");
    await page.getByRole("button", { name: "Create task" }).click();
    await page.getByText("Browser task", { exact: true }).waitFor();
    assert.equal((await call(first, "GET", path + "/tasks")).data.find(t => t.title === "Browser task").status, "IN_PROGRESS");
    await page.goto("/ai");
    await page.locator("#ai-project-select").selectOption(project._id);
    await page.getByPlaceholder("Try overdue", { exact: false }).fill("Create task: Confirmed task");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await page.getByRole("button", { name: "Confirm task" }).click();
    await page.getByText("Created task: Confirmed task").waitFor();
    assert.deepEqual(errors, []);
    console.log("Project creation, archive filter, task creation and assistant confirmation passed");
    await page.goto("/tasks?projectId=" + project._id);
    await page.getByRole("button", { name: "New Task" }).click();
    await page.locator('input[name="title"]').fill("Email assignment");
    await page.locator("#task-assignee").selectOption("email");
    await page.locator("#invite-email").fill("newperson@example.invalid");
    await page.getByRole("button", { name: "Create task" }).click();
    await page.getByText(/Invitation sent/).first().waitFor();
    const third = await browser.newContext({ baseURL });
    const newcomer = await signup(third, "newperson");
    const [offer] = await call(third,"GET","workspace/task-invites");
    assert.equal(offer.title, "Email assignment");
    await call(second,"POST","workspace/task-invites/" + offer._id + "/accept",{},404);
    await call(third,"POST","workspace/task-invites/" + offer._id + "/accept");
    assert.equal((await call(third,"GET",offer._id)).data.assignedTo._id,newcomer._id);
    await call(second,"POST",path + "/tasks",{ title:"Denied",inviteEmail:owner.email },403);
    assert.equal((await call(first,"PATCH",offer._id,{inviteEmail:member.email})).data.delivery,"assigned");
    console.log("New recipient, verified acceptance, role checks and assignment by email passed");
    Object.assign(process.env, { GITHUB_CLIENT_ID: "test", GITHUB_CLIENT_SECRET: randomUUID(),
        GITHUB_COOKIE_KEY: randomUUID(), GITHUB_WEBHOOK_SECRET: randomUUID() });
    const originalFetch = globalThis.fetch;
    const issue = { number: 2, title: "Fix search", state: "open", updated_at: "2026-01-01T10:00:00Z" };
    let pull;
    const repository = { id: 24, full_name: "team/demo", default_branch: "main",
        owner: { login: "team" }, permissions: { admin: true, push: true } };
    globalThis.fetch = async (url, options) => {
        if (url === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "mock" });
        const route = new URL(url).pathname;
        if (route === "/user") return Response.json({ login: "leader" });
        if (route === "/user/installations") return Response.json({ total_count: 1,
            installations: [{ id: 5, account: { login: "team" }, permissions: { issues: "write", actions: "read" } }] });
        if (route === "/user/installations/5/repositories") return Response.json({ total_count: 1, repositories: [repository] });
        if (route === "/repos/team/demo") return Response.json(repository);
        if (route.endsWith("/contents")) return Response.json([{ name: "README.md", path: "README.md", type: "file", size: 5 }]);
        if (route.endsWith("/contents/README.md")) return Response.json({ content: "SGVsbG8=", encoding: "base64", size: 5 });
        if (route.endsWith("/branches")) return Response.json([{ name: "main", protected: true, commit: { sha: "abc" } }]);
        if (route.endsWith("/commits")) return Response.json([{ sha: "abc", commit: { message: "Initial commit" } }]);
        if (route.endsWith("/actions/runs")) return Response.json({ workflow_runs: [{ id: 3, head_sha: "abc", name: "Build", conclusion: "success" }] });
        if (route.endsWith("/issues")) return Response.json([issue, { number: 3, pull_request: {} }]);
        if (route.endsWith("/issues/2")) {
            if (options.method === "PATCH") Object.assign(issue, JSON.parse(options.body), { updated_at: "2026-01-02T10:00:00Z" });
            return Response.json(issue);
        }
        if (route.endsWith("/pulls/8")) return Response.json(pull);
        if (route.endsWith("/pulls/8/files")) return Response.json([{ filename: "README.md", patch: "+Review me" }]);
        if (route.endsWith("/pulls/8/reviews")) return Response.json(options.method === "GET" ? [] :
            { id: 1, state: "APPROVED", submitted_at: new Date(Date.now()+1000) });
        if (route.endsWith("/pulls/8/merge")) {
            assert.equal(options.method,"PUT");
            assert.equal(JSON.parse(options.body).sha, "abc");
            return Response.json({ merged: true });
        }
        if (route.endsWith("/git/ref/heads/main")) return Response.json({ object: { sha: "abc" } });
        if (route.endsWith("/git/refs")) return Response.json({});
        if (route.endsWith("/pulls") && options.method === "GET") return Response.json(pull ? [pull] : []);
        if (route.endsWith("/pulls")) {
            pull = { number: 8, updated_at: new Date(), title: "Ship feature", state: "open", mergeable: false,
                user: { login: "contributor" }, changed_files: 1,
                head: { ref: JSON.parse(options.body).head, repo: repository, sha: "abc" }, base: { repo: repository, ref: "main" } };
            return Response.json(pull);
        }
        throw Error("Unexpected GitHub request");
    };
    const connection = await call(first,"POST","github/connect",{ back: "/" + path });
    const state = new URL(connection.url).searchParams.get("state");
    await call(first,"GET","github/callback?code=test&state=" + state);
    assert.equal((await call(first,"GET","github/session")).login, "leader");
    await call(second,"POST","github/" + path,{ name: "team/demo" },403);
    await call(first,"POST","github/" + path,{ name: "team/demo" });
    const repoPath = "github/" + path + "/repos/24";
    await call(first, "GET", "github/" + path + "/repos/42/files", undefined, 404);
    await call(first, "GET", repoPath + "/files?path=..%2Fprivate", undefined, 400);
    await call(second, "GET", repoPath + "/files", undefined, 403);
    assert.equal((await call(first, "GET", repoPath + "/issues")).items.length, 1);
    const imported = await call(first, "POST", repoPath + "/issues/2/import");
    assert.equal((await call(first, "POST", repoPath + "/issues/2/import")).id, imported.id);
    await call(first, "PATCH", imported.id, { title: "New title" });
    await call(first, "POST", repoPath + "/issues/2/publish");
    assert.equal(issue.title, "New title");
    const issueBody = JSON.stringify({ repository, action: "closed", issue: { ...issue, state: "closed", updated_at: "2026-01-03T10:00:00Z" } });
    const issueSignature = createHmac("sha256", process.env.GITHUB_WEBHOOK_SECRET).update(issueBody).digest("hex");
    const issueDelivery = await first.request.post("/api/github/webhook", { data: issueBody, headers: {
        "content-type": "application/json", "x-github-event": "issues", "x-hub-signature-256": "sha256=" + issueSignature } });
    assert.equal(issueDelivery.status(),204);
    assert.equal((await call(first,"GET",imported.id)).data.status, "COMPLETED");
    await page.goto("/projects");
    await page.getByRole("link", { name: "GitHub workspace" }).click();
    await page.getByRole("button", { name: "Close workspace" }).click();
    await page.getByRole("button", { name: "Browse repositories" }).click();
    await page.getByRole("button", { name: "team/demo", exact:true }).click();
    assert.equal(await page.getByLabel("GitHub repository").inputValue(), "team/demo");
    await page.getByRole("button", { name: "Open workspace" }).click();
    const workspace = page.locator(".repo-browser");
    const tab = name => workspace.getByRole("button", { name, exact: true }).click();
    await tab("README.md");
    await workspace.getByText("Hello").waitFor();
    await tab("Branches");
    await workspace.getByText("protected", {exact:true}).waitFor();
    await tab("Commits");
    await workspace.getByText(/Initial commit/).waitFor();
    await tab("Actions");
    await workspace.getByText("success").waitFor();
    await tab("Issues");
    await workspace.getByText(/New title/).waitFor();
    const work = (await call(first,"POST",path + "/tasks",{ title: "Ship feature" })).data;
    const route = "github/" + path + "/tasks/" + work._id;
    await page.goto("/tasks?projectId=" + project._id + "&task=" + work._id);
    await page.getByText("Checklist & comments / GitHub").first().click();
    await page.getByRole("button", { name: "Create task branch" }).click();
    await page.getByRole("button", { name: "Copy Git commands" }).waitFor();
    const started = await call(first,"POST",route + "/branch",{ repo: 24 });
    assert.equal(started.status, "IN_PROGRESS");
    await call(first,"PATCH",work._id,{ status: "COMPLETED" },403);
    const review = await call(first,"POST",route + "/pull",{ repo: 24 });
    assert.equal(review.status, "IN_REVIEW");
    await page.goto("/" + path + "?repo=24&pull=8");
    await workspace.getByText("conflicts", { exact:true }).waitFor();
    await workspace.locator("summary").click();
    await workspace.getByText(/Review me/).waitFor();
    const pullPath = repoPath + "/pulls/8";
    await call(first, "POST", pullPath + "/merge", { sha: "abc", base: "main" },409);
    pull.mergeable = true;
    await call(first, "POST", pullPath + "/merge", { sha: "stale", base: "main" },409);
    await call(first, "POST", pullPath + "/reviews", { sha: "abc", event: "APPROVE", body: "" });
    assert.equal((await call(first,"GET",work._id)).data.development.phase, "APPROVED");
    const wrongTarget = JSON.stringify({ action: "closed", repository, pull_request: { ...pull,
        merged: true, base: { repo: repository, ref: "unexpected" } } });
    const wrongSignature = createHmac("sha256", process.env.GITHUB_WEBHOOK_SECRET).update(wrongTarget).digest("hex");
    await first.request.post("/api/github/webhook", { data: wrongTarget, headers: {
        "content-type": "application/json", "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + wrongSignature } });
    assert.equal((await call(first,"GET",work._id)).data.status,"IN_REVIEW");
    assert.deepEqual(errors, []);
    console.log("Explorer, history, Actions, issue sync, review, conflicts and stale merge protection passed");
    const body = JSON.stringify({ action: "closed", repository, pull_request: { number: 8, merged: true,
        updated_at: new Date(), head: { ref: started.development.branch, repo: repository },
        base: { ref: "main", repo: repository } } });
    const signature = createHmac("sha256", process.env.GITHUB_WEBHOOK_SECRET).update(body).digest("hex");
    for (const value of ["bad", signature, signature]) {
        const response = await first.request.post("/api/github/webhook", { data: body, headers: {
            "content-type": "application/json", "x-github-event": "pull_request", "x-hub-signature-256": "sha256=" + value } });
        assert.equal(response.status(), value === "bad" ? 403 : 204);
        if (value === "bad") assert.equal((await call(first,"GET",work._id)).data.status, "IN_REVIEW");
    }
    assert.equal((await call(first,"GET",work._id)).data.status, "COMPLETED");
    await call(first,"POST",pullPath + "/merge", { sha: "abc", base: "main" });
    await call(second,"DELETE",route + "/branch",undefined,403);
    await call(first,"DELETE",route + "/branch");
    assert.equal((await call(first,"GET",work._id)).data.development, undefined);
    globalThis.fetch = originalFetch;
    const planPath = path + "/planning";
    const plan = () => call(first, "GET", planPath);
    const changePlan = async body => call(first, "POST", planPath, { revision:(await plan()).project.planRevision, ...body });
    const sprint = { kind:"sprints", action:"save", name:"Launch", start:"2027-01-01", end:"2027-01-31" };
    await call(second, "POST", planPath, sprint, 403);
    await changePlan(sprint);
    const sprintId = (await plan()).project.sprints[0]._id;
    await changePlan({ kind:"sprints", id:sprintId, action:"start" });
    await changePlan({ kind:"milestones", action:"save", name:"Ship", end:sprint.end });
    const milestone = (await plan()).project.milestones[0]._id;
    const recurring = (await call(first,"POST",path+"/tasks",{title:"Monthly report"})).data;
    const other = (await call(first,"POST",path+"/tasks",{title:"Final review"})).data;
    const schedule = { kind:"task", version:0, rank:1, sprint:sprintId, milestone, start:"2027-01-29", due:sprint.end };
    await changePlan({ ...schedule, id:recurring._id, dependencies:[other._id], repeat:"monthly" });
    await call(first,"POST",planPath,{ ...schedule, id:other._id, dependencies:[recurring._id], revision:(await plan()).project.planRevision },400);
    await changePlan({ ...schedule, id:other._id, dependencies:[] });
    await page.goto("/planning?projectId="+project._id);
    await page.getByRole("button",{name:"Sprints",exact:true}).click();
    await page.getByText("Blocked by Final review").waitFor();
    await page.getByRole("button",{name:/Monthly report/}).click();
    await page.getByLabel("Minutes").fill("42");
    await page.getByRole("button",{name:"Log time"}).click();
    await page.getByRole("button",{name:"Time",exact:true}).click();
    await page.getByText(/42m logged/).waitFor();
    await page.getByRole("button",{name:"Calendar",exact:true}).click();
    await page.locator(".plan-month").waitFor();
    await page.getByRole("button",{name:"Gantt",exact:true}).click();
    await page.locator(".plan-timeline").waitFor();
    await call(first,"PATCH",recurring._id,{status:"COMPLETED"});
    await Promise.all([generateRepeats(project._id),generateRepeats(project._id)]);
    await changePlan({kind:"sprints",id:sprintId,action:"close"});
    const planned = (await plan()).tasks;
    assert.equal(planned.filter(t=>t.title==="Monthly report").length,2);
    assert.equal(planned.find(t=>t.repeat==="monthly").dueDate.slice(0,10),"2027-02-28");
    assert.ok(!planned.find(t=>t._id===other._id).sprint);
    assert.deepEqual(errors, []);
    console.log("Planner roles, sprint rollover, milestones, dependency cycles, calendar, Gantt, time and concurrent repeats passed");
    console.log("GitHub authorization, repository roles, branch, pull request and signed merge passed");
    await call(first,"POST","workspace/" + project._id + "/transfer/" + member._id);
    await call(first,"POST","workspace/" + project._id + "/leave");
    await call(first,"GET",path,undefined,403);
    await call(first,"POST","agent/chat",question,403);
    await call(second,"DELETE",path);
    assert.equal(assets.size,1);
    // Request recovery signed out. Keep the member session for the revocation check.
    const recovery = await browser.newPage({ baseURL });
    await recovery.goto("/login");
    await recovery.getByText("Forgot password?").click();
    await recovery.waitForURL("**/account/forgot");
    await recovery.locator('.account-form input[name=email]').fill(member.email);
    const mailStart = messages.length;
    const response = recovery.waitForResponse("**/api/recovery/forgot", { timeout: 6000 });
    await recovery.getByRole("button",{name:"Request reset link"}).click();
    assert.equal((await response).status(), 200);
    await recovery.getByText(/If registered/).waitFor();
    const findReset = () => messages.slice(mailStart).find(text => text.includes("/account/reset#"));
    for (let i = 0; i < 100 && !findReset(); i++) await new Promise(resolve => setTimeout(resolve, 50));
    assert.ok(findReset(), "Missing reset email");
    const reset = findReset().split("#")[1];
    await recovery.goto("/account/reset#" + reset);
    const replacement = randomUUID();
    await recovery.locator('[name=password]').fill(replacement);
    await recovery.locator('[name=confirm]').fill(replacement);
    await recovery.getByRole("button",{name:"Reset password"}).click();
    await recovery.getByText(/Password updated/).waitFor();
    await call(second,"POST","recovery/reset",{token:reset,password:randomUUID()},400);
    await call(second,"GET","auth/me",undefined,401);
    console.log("Transfer, leave, cleanup and password reset passed");
} finally {
    await browser?.close();
    server?.close();
    await mongoose.disconnect();
    await db.stop();
}
