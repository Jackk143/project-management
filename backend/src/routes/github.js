import { sync } from "../services/githubSync.js";
import { Router } from "express";
import repositories, { syncIssue } from "./repositories.js";
import Project from "../models/project.models.js";
import Task from "../models/task.models.js";
import { verifyJWT, requireProjectRole } from "../middlewares/auth.middlewares.js";
import { configured, localPolling, github, fail, digest, random, seal, open, validSignature } from "../services/github.js";

const router = Router();
const origin = () => (process.env.FRONTEND_URL || "http://localhost:5173").split(",")[0].trim().replace(/\/$/, "");
const cookies = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/github" };
const admins = requireProjectRole("OWNER", "ADMIN");
const team = requireProjectRole("OWNER", "ADMIN", "MEMBER");
const identity = user => ({ user: String(user._id), version: user.sessionVersion ?? 0 });

router.use(verifyJWT, (req,res,next) => {
    res.set("Cache-Control", "no-store");
    req.connectionData = open(req.cookies.pfGithub, req.user);
    next();
});
router.get("/session", (req,res) => res.json({
    enabled: configured(), login: req.connectionData?.login, polling: localPolling()
}));
router.delete("/session", (req,res) => {
    res.clearCookie("pfGithub", cookies).clearCookie("pfState", cookies).sendStatus(204);
});
router.post("/connect", (req,res) => {
    if (!configured()) fail(409, "Configure the GitHub App first.");
    const state = random();
    const verifier = random();
    const back = req.body?.back;
    if (typeof back !== "string" || !/^\/(projects\/[a-f0-9]{24}|tasks)$/.test(back)) fail(400, "Invalid return path.");
    res.cookie("pfState", seal({ ...identity(req.user), state, verifier, back }, 600), { ...cookies, maxAge: 600000 });
    const params = new URLSearchParams({ client_id: process.env.GITHUB_CLIENT_ID, state,
        redirect_uri: origin() + "/api/github/callback", code_challenge_method: "S256",
        code_challenge: digest(verifier).toString("base64url") });
    res.json({ url: "https://github.com/login/oauth/authorize?" + params });
});
router.get("/callback", async (req,res) => {
    const pending = open(req.cookies.pfState, req.user);
    if (!pending?.state || req.query.state !== pending.state) fail(400, "GitHub connection expired. Connect again.");
    res.clearCookie("pfState", cookies);
    const back = origin() + pending.back;
    if (typeof req.query.code !== "string") return res.redirect(back + "?github=cancelled");
    const response = await github(null, "", { client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET, code: req.query.code, code_verifier: pending.verifier,
        redirect_uri: origin() + "/api/github/callback" });
    if (!response.access_token) return res.redirect(back + "?github=failed");
    const token = response.access_token;
    const { login } = await github(token, "/user");
    const ttl = Math.min(28800, response.expires_in || 28800);
    res.cookie("pfGithub", seal({ ...identity(req.user), token, login }, ttl), { ...cookies, maxAge: ttl * 1000 });
    res.redirect(pending.back.startsWith("/projects/") ? back + "?view=GitHub" : back);
});

router.use("/projects/:projectId", async (req,res,next) => {
    req.project = await Project.findOne({ _id: req.params.projectId, status: "ACTIVE" });
    if (!req.project) fail(404, "Project unavailable.");
    next();
});
router.use("/projects/:projectId/repos/:repo", repositories);
function token(req) {
    if (!req.connectionData?.token) fail(403, "Connect GitHub first.");
    return req.connectionData.token;
}
router.get("/installations", async (req,res) => {
    const page = Number(req.query.page || 1);
    if (!Number.isSafeInteger(page) || page < 1) fail(400, "Invalid installation page.");
    const data = await github(token(req), "/user/installations?per_page=100&page=" + page);
    res.json({ more: data.total_count > page * 100, items: data.installations.map(item => ({
        id: item.id, account: item.account.login, issues: item.permissions?.issues, actions: item.permissions?.actions
    })) });
});
router.get("/installations/:installation", async (req,res) => {
    const id = Number(req.params.installation);
    const page = Number(req.query.page || 1);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(page) || page < 1)
        fail(400, "Invalid repository page.");
    const data = await github(token(req), "/user/installations/" + id + "/repositories?per_page=50&page=" + page);
    res.json({ more: data.total_count > page * 50, items: data.repositories.map(repo => ({
        id: repo.id, name: repo.full_name, private: repo.private, archived: repo.archived
    })) });
});
router.post("/projects/:projectId", admins, async (req,res) => {
    const name = req.body?.name;
    if (typeof name !== "string" || !/^[\w-]+\/[\w.-]+$/.test(name) || name.includes("/..") || name.endsWith("/.")) fail(400, "Enter owner/repository.");
    const repo = await github(token(req), "/repos/" + name);
    if (!repo.permissions?.admin || repo.archived) fail(403, "An active repository and GitHub admin access are required.");
    const project = req.project;
    if (!project.repositories.some(item => item.id === repo.id)) {
        project.repositories.push({ id: repo.id, name: repo.full_name, base: repo.default_branch });
        await project.save();
    }
    res.json(project.repositories);
});
router.delete("/projects/:projectId/:repo", admins, async (req,res) => {
    const project = req.project;
    project.repositories = project.repositories.filter(item => item.id !== Number(req.params.repo));
    await project.save();
    res.json(project.repositories);
});

router.delete("/projects/:projectId/tasks/:taskId/branch", admins, async (req,res) => {
    const task = await Task.findOne({ _id: req.params.taskId, project: req.project._id });
    if (!task) fail(404, "Task unavailable.");
    task.development = undefined;
    await task.save();
    res.json({ id: task.id, status: task.status });
});

router.post("/projects/:projectId/tasks/:taskId/:action", team, async (req,res) => {
    const { taskId, action } = req.params;
    const project = req.project;
    const task = await Task.findOne({ _id: taskId, project: project._id });
    if (!task) fail(404, "Task unavailable.");
    if (req.projectMembership.role === "MEMBER" && String(task.assignedTo) !== String(req.user._id))
        fail(403, "Only the assignee or a project manager can start this work.");
    const repo = project.repositories.find(item => item.id === Number(req.body?.repo));
    if (!repo || (task.development && task.development.repo !== repo.id)) fail(409, "Check the task repository.");
    const api = (suffix, body) => github(token(req), "/repos/" + repo.name + suffix, body);
    const remote = await api("");
    if (remote.id !== repo.id || !remote.permissions?.push || remote.archived) fail(403, "GitHub write access is required.");
    if (action === "branch") {
        if (!task.development) {
            if (task.status === "COMPLETED") fail(409, "Reopen this task first.");
            task.development = { repo: repo.id, base: remote.default_branch, branch: "task/" + task.id + "-" + random().slice(0,8), ready: false };
            await task.save();
        }
        const dev = task.development;
        if (!dev.ready) {
            const ref = await api("/git/ref/heads/" + encodeURIComponent(dev.base));
            try {
                await api("/git/refs", { ref: "refs/heads/" + dev.branch, sha: ref.object.sha });
            } catch (error) {
                if (error.statusCode !== 422) throw error;
                await api("/git/ref/heads/" + dev.branch);
            }
            dev.ready = true;
            if (task.status === "TODO") task.status = "IN_PROGRESS";
            await task.save();
        }
    } else if (action === "refresh" && task.development?.ready) {
        const dev = task.development;
        const params = new URLSearchParams({ head: remote.owner.login + ":" + dev.branch, base: dev.base, state: "all" });
        const pulls = await api("/pulls?" + params);
        const pull = pulls.find(item => item.merged_at) || pulls[0];
        if (!pull) fail(404, "No matching pull request yet.");
        const current = await api("/pulls/" + pull.number);
        const payload = { repository: remote, pull_request: current };
        if (current.state === "closed") {
            await sync({ ...payload, action: "closed" });
        } else {
            const reviews = await api("/pulls/" + pull.number + "/reviews?per_page=100");
            const decision = reviews.reverse().find(review => review.commit_id === current.head.sha &&
                ["APPROVED","CHANGES_REQUESTED"].includes(review.state));
            if (decision) {
                await sync({ ...payload, action: "submitted", review: { ...decision, state: decision.state.toLowerCase() } });
            } else {
                await sync({ ...payload, action: "opened" });
            }
        }
    } else if (action === "pull" && task.development?.ready && task.development.phase !== "MERGED") {
        const dev = task.development;
        const params = new URLSearchParams({ head: remote.owner.login + ":" + dev.branch, base: dev.base, state: "open" });
        const existing = await api("/pulls?" + params);
        const pull = existing[0] || await api("/pulls", { title: task.title, head: dev.branch, base: dev.base });
        await sync({ action: "opened", repository: remote, pull_request: pull });
    } else fail(400, "Start the task branch first.");
    const updated = await Task.findById(task.id);
    if (!updated) fail(404, "Task unavailable.");
    res.json({ id: updated.id, development: updated.development, status: updated.status });
});

export async function webhook(req,res) {
    if (!validSignature(req.body, req.get("X-Hub-Signature-256"), process.env.GITHUB_WEBHOOK_SECRET)) return res.sendStatus(403);
    let payload;
    try { payload = JSON.parse(req.body.toString()); }
    catch { return res.sendStatus(400); }
    if (!payload || typeof payload !== "object") return res.sendStatus(400);
    const event = req.get("X-GitHub-Event");
    if (event === "issues") await syncIssue(payload.repository?.id, payload.issue);
    if (["pull_request", "pull_request_review"].includes(event)) await sync(payload);
    if (event === "push" && !payload.deleted && payload.ref?.startsWith("refs/heads/task/")) {
        const branch = payload.ref.slice(11);
        const repo = payload.repository.id;
        const task = await Task.findOne({ "development.branch": branch, "development.repo": repo });
        if (task && await Project.exists({ _id: task.project, status: "ACTIVE", "repositories.id": repo })) {
            await Task.updateOne({ _id: task._id, "development.phase": { $ne: "MERGED" },
                "development.commit": { $in: [null, payload.before] } }, { $set: { "development.commit": payload.after } });
        }
    }
    res.sendStatus(204);
}
export default router;
