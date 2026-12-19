import { Router } from "express";
import mongoose from "mongoose";
import Project from "../models/project.models.js";
import Task from "../models/task.models.js";
import { requireProjectRole } from "../middlewares/auth.middlewares.js";

const router = Router({ mergeParams: true });
const manager = requireProjectRole("OWNER", "ADMIN");
const editor = requireProjectRole("OWNER", "ADMIN", "MEMBER");

function check(valid, message, statusCode = 400) {
    if (!valid) throw Object.assign(new Error(message), { statusCode });
}
function date(value) {
    check(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value,
        "Enter a valid date.");
    return value;
}
router.get("/", requireProjectRole("OWNER","ADMIN","MEMBER","VIEWER"), async (req,res) => {
    const project = await Project.findById(req.params.projectId).select("name status sprints milestones planRevision");
    check(project, "Project unavailable.", 404);
    const tasks = await Task.find({ project: project.id })
        .select("title status priority dueDate assignedTo dependencies sprint milestone rank start repeat nextTask timeLogs")
        .populate("assignedTo timeLogs.user", "name").sort({ createdAt: 1 });
    res.json({ project, tasks, role: req.projectMembership.role });
});

function assertDependencies(task, ids, tasks) {
    check(Array.isArray(ids) && ids.every(id => tasks.has(id)), "Choose tasks in this project.");
    const visited = new Set();
    const pending = [...ids];
    while (pending.length) {
        const id = pending.pop();
        check(id !== task.id, "These dependencies would create a cycle.");
        if (visited.has(id)) continue;
        visited.add(id);
        const row = tasks.get(id);
        if (row) pending.push(...row.dependencies.map(String));
    }
}

async function updateTask(project, body, session) {
    const rows = await Task.find({ project: project.id }).select("dependencies status nextTask repeat dueDate start rank sprint milestone repeatDay remindedFor __v").session(session);
    const tasks = new Map(rows.map(row => [row.id, row]));
    const task = tasks.get(body.id);
    check(task, "Task unavailable.", 404);
    check(body.version === task.__v, "Task changed. Refresh the planner.", 409);
    check(!body.sprint || project.sprints.some(s => s.id === body.sprint && s.state !== "closed"), "Choose an open sprint.");
    check(!body.milestone || project.milestones.some(m => m.id === body.milestone), "Invalid milestone.");
    check(Number.isInteger(body.rank) && body.rank >= 0 && body.rank <= 999999, "Enter a valid backlog rank.");
    if (body.start) date(body.start);
    if (body.due) date(body.due);
    check(!body.start || !body.due || body.start <= body.due, "Start must be on or before the deadline.");
    check(!body.repeat || (body.due && !task.nextTask && ["daily","weekly","monthly"].includes(body.repeat)),
        "Repeating tasks need a deadline and cannot already have a successor.");
    assertDependencies(task, body.dependencies, tasks);
    const changedDate = (task.dueDate?.toISOString().slice(0,10) || "") !== body.due;
    if (changedDate) {
        task.dueDate = body.due || null;
        task.set("repeatDay", undefined);
        task.set("remindedFor", undefined);
    }
    task.set({ start: body.start || undefined, rank: body.rank, sprint: body.sprint || null,
        milestone: body.milestone || null, dependencies: [...new Set(body.dependencies)], repeat: body.repeat || undefined });
    await task.save({ session });
}

router.post("/", manager, async (req,res) => {
    const body = req.body || {};
    await mongoose.connection.transaction(async session => {
        const project = await Project.findById(req.params.projectId).session(session);
        check(project?.status === "ACTIVE", "Project unavailable.", 409);
        check(project.planRevision === body.revision, "Planning changed. Refresh to see the latest version.", 409);
        project.planRevision++;
        if (body.kind === "task") {
            await updateTask(project, body, session);
        } else {
            check(["sprints","milestones"].includes(body.kind), "Invalid plan.");
            const sprint = body.kind === "sprints";
            const list = project[body.kind];
            const entry = list.find(item => item.id === body.id);
            if (body.action === "save") {
                const name = typeof body.name === "string" && body.name.trim();
                check(name && name.length <= 100, "Enter a name up to 100 characters.");
                const values = { name, end: date(body.end) };
                if (sprint) {
                    values.start = date(body.start);
                    check(values.start <= values.end, "Check the sprint dates.");
                }
                if (body.id) {
                    check(entry && entry.state !== "closed", "Plan unavailable.");
                    entry.set(values);
                } else list.push(sprint ? { ...values, state: "planned" } : { ...values, reached: false });
            } else {
                check(entry, "Plan unavailable.", 404);
                if (!sprint && body.action === "toggle") entry.reached = !entry.reached;
                else if (sprint && body.action === "start") {
                    check(entry.state === "planned" && !list.some(s => s.state === "active"), "Finish the active sprint first.");
                    entry.state = "active";
                } else if (sprint && body.action === "close") {
                    check(entry.state === "active", "Start the sprint first.");
                    entry.state = "closed";
                    await Task.updateMany({ project: project.id, sprint: entry.id, status: { $ne: "COMPLETED" } },
                        { $unset: { sprint: 1 }, $inc: { __v: 1 } }, { session });
                } else if (body.action === "remove") {
                    const field = sprint ? "sprint" : "milestone";
                    check(!await Task.exists({ project: project.id, [field]: entry.id }).session(session),
                        "Move linked tasks before removing this item.");
                    entry.deleteOne();
                } else check(false, "Unknown action.");
            }
        }
        await project.save({ session });
    });
    res.sendStatus(204);
});

router.post("/time", editor, async (req,res) => {
    const { id, minutes, day, note, remove } = req.body || {};
    const task = await Task.findOne({ _id: id, project: req.params.projectId });
    check(task && await Project.exists({ _id: req.params.projectId, status: "ACTIVE" }), "Task unavailable.", 404);
    if (remove) {
        const log = task.timeLogs.id(remove);
        check(log && String(log.user) === req.user.id, "You can remove only your own entries.", 403);
        log.deleteOne();
    } else {
        check(Number.isInteger(minutes) && minutes > 0 && minutes <= 1440, "Enter 1 to 1440 minutes.");
        check(typeof note === "string" && note.length <= 300, "Use a shorter note.");
        task.timeLogs.push({ user: req.user._id, minutes, date: date(day), note });
    }
    await task.save();
    res.sendStatus(204);
});
export default router;
