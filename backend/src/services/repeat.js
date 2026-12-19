import mongoose from "mongoose";
import Project from "../models/project.models.js";
import Task from "../models/task.models.js";

export function nextDate(date, repeat, anchor) {
    const next = new Date(date);
    if (repeat === "monthly") {
        next.setUTCMonth(next.getUTCMonth() + 2, 0);
        next.setUTCDate(Math.min(anchor, next.getUTCDate()));
    } else next.setUTCDate(next.getUTCDate() + (repeat === "weekly" ? 7 : 1));
    return next;
}

export async function generateRepeats(project) {
    const filter = { status: "COMPLETED", repeat: { $in: ["daily","weekly","monthly"] },
        nextTask: null, dueDate: { $ne: null } };
    if (project) filter.project = project;
    const pending = await Task.find(filter).select("_id");
    for (const { _id } of pending) {
        await mongoose.connection.transaction(async session => {
            const task = await Task.findOne({ ...filter, _id }).session(session);
            if (!task) return;
            const active = await Project.findOneAndUpdate({ _id: task.project, status: "ACTIVE" },
                { $inc: { planRevision: 1 } }, { session });
            if (!active) return;
            const { title, description, createdBy, assignedTo, priority, repeat, dueDate } = task;
            const repeatDay = task.repeatDay || dueDate.getUTCDate();
            const nextDue = nextDate(dueDate, repeat, repeatDay);
            const duration = task.start ? Date.parse(dueDate.toISOString().slice(0,10)) - Date.parse(task.start) : 0;
            const next = new Task({ project: task.project, title, description, createdBy, assignedTo, priority,
                repeat, repeatDay, dueDate: nextDue,
                start: task.start ? new Date(+nextDue - duration).toISOString().slice(0,10) : undefined,
                checklist: task.checklist.map(item => ({ label: item.label, done: false })) });
            await next.save({ session });
            task.nextTask = next._id;
            task.repeat = undefined;
            await task.save({ session });
        });
    }
}

export function scheduleRepeats() {
    async function run() {
        try { await generateRepeats(); }
        catch (error) { console.error("Recurring task generation failed", error.name); }
        setTimeout(run, 60000).unref();
    }
    run();
}
