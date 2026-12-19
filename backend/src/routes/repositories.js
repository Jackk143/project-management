import { Router } from "express";
import Project from "../models/project.models.js";
import Task from "../models/task.models.js";
import { requireProjectRole } from "../middlewares/auth.middlewares.js";
import { fail, github } from "../services/github.js";
import { sync } from "../services/githubSync.js";

const router = Router({ mergeParams: true });
const manager = requireProjectRole("OWNER", "ADMIN");
const contributor = requireProjectRole("OWNER", "ADMIN", "MEMBER");
const encode = encodeURIComponent;

function number(value) {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 1) fail(400, "Invalid GitHub number.");
    return n;
}

function page(query) {
    return new URLSearchParams({ page: number(query.page ?? 1), per_page: 25 });
}

function branch(value) {
    if (typeof value !== "string" || !value || value.length > 240 || value.includes("..") ||
        value.startsWith("-") || value.split("/").some(part => !part || part.startsWith("."))) {
        fail(400, "Enter a valid branch name.");
    }
    return value;
}

router.use(requireProjectRole("OWNER", "ADMIN", "MEMBER", "VIEWER"), async (req,res,next) => {
    const link = req.project.repositories.find(repo => repo.id === number(req.params.repo));
    if (!link) fail(404, "Link this repository to the project first.");
    const token = req.connectionData?.token;
    if (!token) fail(403, "Connect GitHub first.");
    req.remote = await github(token, "/repos/" + link.name);
    if (req.remote.id !== link.id) fail(409, "Repository identity changed. Relink the repository.");
    if (req.method !== "GET" && (req.remote.archived || !req.remote.permissions?.push)) {
        fail(403, "An active repository and GitHub write access are required.");
    }
    req.repoApi = (path, body, method) => github(token, "/repos/" + link.name + path, body, method);
    next();
});

router.get("/files", async (req,res) => {
    const path = req.query.path ?? "";
    if (typeof path !== "string" || path.length > 4096 || (path && path.split("/").some(part =>
        !part || part === "." || part === ".." || part.includes("\\")))) fail(400, "Invalid file path.");
    const ref = branch(req.query.ref || req.remote.default_branch);
    const suffix = path ? "/" + path.split("/").map(encode).join("/") : "";
    const data = await req.repoApi("/contents" + suffix + "?ref=" + encode(ref));
    if (Array.isArray(data)) {
        return res.json({ files: data.map(({ name, type, path, size }) => ({ name, type, path, size })),
            truncated: data.length === 1000 });
    }
    let text = null;
    if (data.encoding === "base64" && data.size <= 200000) {
        const bytes = Buffer.from(data.content, "base64");
        if (!bytes.includes(0)) text = bytes.toString("utf8");
    }
    res.json({ text, size: data.size });
});

router.get("/branches", async (req,res) => {
    const rows = await req.repoApi("/branches?" + page(req.query));
    const tasks = await Task.find({ project: req.project._id, "development.repo": req.remote.id,
        "development.branch": { $in: rows.map(row => row.name) } }).select("title development.branch").lean();
    res.json(rows.map(row => ({
        name: row.name, protected: row.protected, sha: row.commit.sha,
        main: row.name === req.remote.default_branch,
        task: tasks.find(task => task.development.branch === row.name)?._id
    })));
});

router.post("/branches", contributor, async (req,res) => {
    const name = branch(req.body?.name);
    if (name.startsWith("task/")) fail(400, "Create task branches from the assigned task.");
    const source = branch(req.body?.source || req.remote.default_branch);
    const ref = await req.repoApi("/git/ref/heads/" + encode(source));
    await req.repoApi("/git/refs", { ref: "refs/heads/" + name, sha: ref.object.sha });
    res.status(201).json({ name });
});

router.get("/commits", async (req,res) => {
    const params = page(req.query);
    params.set("sha", branch(req.query.ref || req.remote.default_branch));
    const rows = await req.repoApi("/commits?" + params);
    res.json(rows.map(({ sha, commit, author }) => ({ sha, title: commit.message.split("\n")[0],
        author: author?.login || commit.author?.name, date: commit.author?.date })));
});

router.get("/runs", async (req,res) => {
    const params = page(req.query);
    if (req.query.ref) params.set("branch", branch(req.query.ref));
    if (req.query.sha) {
        if (!/^[a-f0-9]{40}$/.test(req.query.sha)) fail(400, "Invalid commit.");
        params.set("head_sha", req.query.sha);
    }
    const data = await req.repoApi("/actions/runs?" + params);
    res.json(data.workflow_runs.map(run => ({
        id: run.id, name: run.name, branch: run.head_branch, status: run.conclusion || run.status,
        sha: run.head_sha, date: run.created_at
    })));
});

router.get("/pulls", async (req,res) => {
    const params = page(req.query);
    params.set("state", req.query.state === "closed" ? "closed" : "open");
    const rows = await req.repoApi("/pulls?" + params);
    res.json(rows.map(pr => ({ number: pr.number, title: pr.title, head: pr.head.label, base: pr.base.ref,
        author: pr.user?.login, state: pr.merged_at ? "merged" : pr.draft ? "draft" : pr.state })));
});

router.get("/pulls/:pull", async (req,res) => {
    const path = "/pulls/" + number(req.params.pull);
    const [pr, files, reviews] = await Promise.all([
        req.repoApi(path), req.repoApi(path + "/files?" + page(req.query)), req.repoApi(path + "/reviews?per_page=100")
    ]);
    res.json({ number: pr.number, title: pr.title, sha: pr.head.sha, base: pr.base.ref,
        author: pr.user?.login, state: pr.merged ? "merged" : pr.state, draft: pr.draft,
        mergeable: pr.mergeable, filesCount: pr.changed_files,
        files: files.map(file => ({ name: file.filename, added: file.additions, removed: file.deletions,
            patch: file.patch?.slice(0, 20000), truncated: file.patch?.length > 20000 })),
        reviews: reviews.map(review => ({ id: review.id, user: review.user?.login, body: review.body,
            state: review.state, sha: review.commit_id })) });
});

router.post("/pulls/:pull/reviews", contributor, async (req,res) => {
    const path = "/pulls/" + number(req.params.pull);
    const { event, body, sha } = req.body || {};
    if (!["APPROVE","REQUEST_CHANGES","COMMENT"].includes(event) || typeof body !== "string" ||
        body.length > 10000 || (event !== "APPROVE" && !body.trim())) fail(400, "Enter a valid review.");
    const pr = await req.repoApi(path);
    if (pr.state !== "open" || sha !== pr.head.sha) fail(409, "Pull request changed. Refresh before reviewing.");
    if (event !== "COMMENT" && pr.user?.login === req.connectionData.login) fail(403, "Ask another contributor to review your work.");
    const review = await req.repoApi(path + "/reviews", { event, body, commit_id: sha });
    await sync({ action: "submitted", repository: req.remote, pull_request: pr,
        review: { ...review, state: review.state.toLowerCase() } });
    res.status(201).json({ id: review.id });
});

router.post("/pulls/:pull/merge", manager, async (req,res) => {
    const path = "/pulls/" + number(req.params.pull);
    const pr = await req.repoApi(path);
    if (pr.state !== "open" || pr.draft || pr.mergeable !== true || req.body?.sha !== pr.head.sha ||
        req.body.base !== pr.base.ref || pr.base.repo.id !== req.remote.id) {
        fail(409, "Refresh the pull request and check its target, conflicts and merge status.");
    }
    const result = await req.repoApi(path + "/merge", { sha: pr.head.sha }, "PUT");
    if (!result.merged) fail(409, "GitHub blocked the merge. Check required reviews and builds.");
    await sync({ action: "closed", repository: req.remote, pull_request: { ...pr, merged: true } });
    res.json({ merged: true });
});

function issueFields(repo, issue) {
    return { repo, number: issue.number, updated: new Date(issue.updated_at), state: issue.state,
        title: issue.title.trim().slice(0,200) };
}

// Preserve local edits. A task with a development branch completes through its merge.
export async function syncIssue(repo, issue, projectId) {
    if (!Number.isSafeInteger(repo) || !Number.isSafeInteger(issue?.number) || issue.pull_request ||
        !issue.title?.trim() || !["open","closed"].includes(issue.state) || !Number.isFinite(Date.parse(issue.updated_at))) return;
    const fields = issueFields(repo, issue);
    const projects = await Project.find({ status: "ACTIVE", "repositories.id": repo,
        ...(projectId && { _id: projectId }) }).distinct("_id");
    const filter = { project: { $in: projects }, "githubIssue.repo": repo, "githubIssue.number": issue.number,
        "githubIssue.updated": { $lt: fields.updated } };
    const tasks = await Task.find(filter);
    for (const task of tasks) {
        const update = { githubIssue: fields };
        if (task.title === task.githubIssue.title) update.title = fields.title;
        if (!task.development && task.githubIssue.state !== issue.state) {
            if (issue.state === "closed") update.status = "COMPLETED";
            else if (task.status === "COMPLETED") update.status = "TODO";
        }
        await Task.updateOne({ ...filter, _id: task._id, __v: task.__v }, { $set: update, $inc: { __v: 1 } });
    }
}

router.get("/issues", async (req,res) => {
    const params = page(req.query);
    params.set("state", req.query.state === "closed" ? "closed" : "open");
    params.set("sort", "updated");
    const rows = await req.repoApi("/issues?" + params);
    const tasks = await Task.find({ project: req.project._id, "githubIssue.repo": req.remote.id,
        "githubIssue.number": { $in: rows.map(row => row.number) } }).select("title status githubIssue");
    const items = rows.filter(issue => !issue.pull_request).map(issue => {
        const task = tasks.find(t => t.githubIssue.number === issue.number);
        return { number: issue.number, title: issue.title, state: issue.state, author: issue.user?.login,
            task: task && { id: task.id, title: task.title, status: task.status } };
    });
    res.json({ items, more: rows.length === 25 });
});

router.post("/issues/:issue/:action", manager, async (req,res) => {
    const repo = req.remote.id;
    const project = req.project._id;
    const path = "/issues/" + number(req.params.issue);
    const issue = await req.repoApi(path);
    if (issue.pull_request || !issue.title?.trim()) fail(400, "Select a GitHub issue.");
    const filter = { project, "githubIssue.repo": repo, "githubIssue.number": issue.number };
    const fields = issueFields(repo, issue);
    if (req.params.action === "import") {
        await Task.updateOne(filter, { $setOnInsert: {
            project, createdBy: req.user._id, title: fields.title, githubIssue: fields, createdAt: new Date(), updatedAt: new Date(),
            status: fields.state === "closed" ? "COMPLETED" : "TODO"
        } }, { upsert: true, timestamps: false });
        await syncIssue(repo, issue, project);
    } else if (req.params.action === "publish") {
        const task = await Task.findOne(filter);
        if (!task || task.githubIssue.updated.getTime() !== fields.updated.getTime() ||
            fields.title !== task.githubIssue.title || fields.state !== task.githubIssue.state)
            fail(409, "Sync the latest GitHub issue before publishing.");
        const changes = { state: task.status === "COMPLETED" ? "closed" : "open" };
        if (task.title !== fields.title) changes.title = task.title;
        const result = await req.repoApi(path, changes, "PATCH");
        await Task.updateOne({ ...filter, _id: task._id, "githubIssue.updated": { $lte: new Date(result.updated_at) } },
            { $set: { githubIssue: issueFields(repo, result) }, $inc: { __v: 1 } });
    } else fail(400, "Unknown issue action.");
    const task = await Task.findOne(filter);
    res.json({ id: task.id, title: task.title, status: task.status });
});

export default router;
