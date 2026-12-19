import { Router } from "express";
import mongoose from "mongoose";
import Member from "../models/projectmember.models.js";
import Project from "../models/project.models.js";
import Task from "../models/task.models.js";
import { createHash } from "node:crypto";
import { GuestInvite, Invitation, Activity, record } from "../models/workspace.js";
import { verifyJWT, requireProjectRole } from "../middlewares/auth.middlewares.js";

const router = Router();
function guestFilter(token) {
    check(typeof token === "string" && /^[a-f0-9]{64}$/.test(token), "Invalid invitation");
    return { digest: createHash("sha256").update(token).digest("hex"), expiresAt: { $gt: new Date() } };
}

router.post("/guest/preview", async ({ body }, res) => {
    const invite = await GuestInvite.findOne(guestFilter(body?.token)).populate("project", "name");
    check(invite?.project, "Invitation expired, cancelled or already used.", 404);
    res.json(invite);
});
router.use(verifyJWT);
router.post("/guest/:action", async ({ body, params, user }, res) => {
    check(["accept", "decline"].includes(params.action), "Invalid response");
    const filter = { ...guestFilter(body?.token), email: user.email.toLowerCase() };
    let projectId;
    await mongoose.connection.transaction(async session => {
        const invite = await GuestInvite.findOneAndDelete(filter, { session });
        check(invite, "Invitation unavailable for this account.", 404);
        const { project, role } = invite;
        projectId = project;
        if (params.action === "decline") return;
        check(await Project.exists({ _id: project }).session(session), "Project removed", 404);
        await Member.updateOne({ project, user: user._id }, { $setOnInsert: { role } }, { upsert: true, session });
        await Invitation.deleteOne({ project, user: user._id }, { session });
        await Activity.create([{ project, actor: user._id, text: "Joined by invitation" }], { session });
    });
    res.json({ projectId });
});
const manager = requireProjectRole("OWNER", "ADMIN");
const scope = async user => Member.distinct("project", { user });
function check(value, message, statusCode = 400) {
    if (!value) throw Object.assign(new Error(message), { statusCode });
}
router.get("/task-invites", async ({ user }, res) => {
    if (!user.emailVerified) return res.json([]);
    res.json(await Task.find({ inviteEmail: user.email, inviteUntil: { $gt: new Date() } })
        .select("project title inviteUntil").populate("project", "name"));
});
router.post("/task-invites/:id/:action", async ({ user, params }, res) => {
    check(user.emailVerified, "Verify your email first", 403);
    check(["accept","decline"].includes(params.action), "Invalid response");
    const accept = params.action === "accept";
    await mongoose.connection.transaction(async session => {
        const task = await Task.findOneAndUpdate({
            _id: params.id, inviteEmail: user.email, inviteUntil: { $gt: new Date() }, assignedTo: null
        }, { $unset: { inviteEmail: 1, inviteUntil: 1 }, $set: { assignedTo: accept ? user._id : null } }, { session });
        check(task, "Invitation expired or replaced", 404);
        if (accept) {
            const project = task.project;
            check(await Project.exists({ _id: project }).session(session), "Project removed", 404);
            await Member.updateOne({ project, user: user._id }, { $setOnInsert: { role: "MEMBER" } }, { upsert: true, session });
            await Invitation.deleteOne({ project, user: user._id }, { session });
            await Activity.create([{ project, actor: user._id, task: task._id, text: "Accepted task: " + task.title }], { session });
        }
    });
    res.sendStatus(204);
});
router.get("/invitations", async ({ user }, res) => {
    res.json(await Invitation.find({ user: user._id }).populate("project", "name"));
});
router.get("/:projectId/pending", manager, async ({ params }, res) => {
    const project = params.projectId;
    const members = await Invitation.find({ project }).populate("user", "username name");
    const guests = await GuestInvite.find({ project, expiresAt: { $gt: new Date() } });
    res.json([...members, ...guests]);
});
router.delete("/:projectId/pending/:id", manager, async ({ params }, res) => {
    await GuestInvite.deleteOne({ project: params.projectId, _id: params.id });
    await Invitation.deleteOne({ project: params.projectId, _id: params.id });
    res.sendStatus(204);
});
router.post("/invitations/:id/:action", async ({ params, user }, res) => {
    check(["accept", "decline"].includes(params.action), "Invalid response");
    await mongoose.connection.transaction(async session => {
        const invitation = await Invitation.findOneAndDelete({ _id: params.id, user: user._id }, { session });
        check(invitation, "Invitation no longer available", 404);
        if (params.action === "accept") {
            const { project, role } = invitation;
            check(await Project.exists({ _id: project }).session(session), "Project removed", 404);
            await Member.create([{ project, role, user: user._id }], { session });
            await Activity.create([{ project, actor: user._id, text: "Joined the project" }], { session });
        }
    });
    res.sendStatus(204);
});
router.post("/:projectId/leave", requireProjectRole("ADMIN","MEMBER","VIEWER"), async ({ params, user }, res) => {
    const project = params.projectId;
    await mongoose.connection.transaction(async session => {
        const removed = await Member.deleteOne({ project, user: user._id, role: { $ne: "OWNER" } }, { session });
        check(removed.deletedCount, "Transfer ownership first");
        await Task.updateMany({ project, assignedTo: user._id }, { $set: { assignedTo: null } }, { session });
        await Activity.create([{ project, actor: user._id, text: "Left the project" }], { session });
    });
    res.sendStatus(204);
});
router.post("/:projectId/transfer/:target", requireProjectRole("OWNER"), async ({ params, user }, res) => {
    const { projectId: project, target } = params;
    await mongoose.connection.transaction(async session => {
        const updated = await Project.updateOne({ _id: project, owner: user._id }, { owner: target }, { session });
        check(updated.modifiedCount, "Select another member");
        const promoted = await Member.updateOne({ project, user: target, role: { $ne: "OWNER" } }, { role: "OWNER" }, { session });
        check(promoted.modifiedCount, "Select an existing member");
        await Member.updateOne({ project, user: user._id }, { role: "ADMIN" }, { session });
        await Activity.create([{ project, actor: user._id, text: "Transferred project ownership" }], { session });
    });
    res.sendStatus(204);
});

router.get("/overview", async ({ user }, res) => {
    const ids = await scope(user._id);
    const tasks = await Task.find({ project: { $in: ids } }).select("project title status dueDate assignedTo development.branch").populate("assignedTo","name username");
    res.json(tasks);
});
router.get("/feed", async ({ user, query }, res) => {
    const ids = await scope(user._id);
    const filter = { project: { $in: ids } };
    if (query.task) filter.task = String(query.task);
    if (query.comments) filter.comment = true;
    const items = await Activity.find(filter).sort({ createdAt: -1 }).limit(100)
        .populate("actor","name username").populate("project","name").lean();
    res.json(items.map(({seen, ...item}) => ({ ...item, unread: !seen.some(id => id.equals(user._id)) })));
});
router.post("/read", async ({ user, body }, res) => {
    check(Array.isArray(body.ids) && body.ids.length <= 100, "Invalid activity list");
    await Activity.updateMany({ project: { $in: await scope(user._id) }, _id: { $in: body.ids } },
        { $addToSet: { seen: user._id } });
    res.sendStatus(204);
});
router.post("/tasks/:id/comments", async ({ params, user, body }, res) => {
    const task = await Task.findById(params.id);
    check(task, "Task unavailable", 404);
    const member = await Member.findOne({ project: task.project, user: user._id });
    check(member && member.role !== "VIEWER", "No permission to comment", 403);
    const text = typeof body.text === "string" && body.text.trim();
    check(text && text.length <= 2000, "Enter a comment of up to 2000 characters");
    const mentions = Array.from(text.matchAll(/(?:^|\s)@([\w.-]+)/g), m => m[1]);
    res.status(201).json(await record(task.project, user._id, text, { task: task._id, comment: true, mentions }));
});
export default router;
