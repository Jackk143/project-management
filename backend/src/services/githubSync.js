import Task from "../models/task.models.js";
import Project from "../models/project.models.js";
import { pullChange } from "./github.js";

export async function sync(payload) {
    const event = pullChange(payload);
    if (!event || typeof event.branch !== "string" || typeof event.base !== "string") return;
    const { branch, repo, base, eventAt, phase, status, pull } = event;
    const task = await Task.findOne({ "development.branch": branch, "development.repo": repo, "development.base": base });
    if (!task || !await Project.exists({ _id: task.project, status: "ACTIVE", "repositories.id": repo })) return;
    const filter = { _id: task._id, "development.branch": branch, "development.phase": { $ne: "MERGED" } };
    if (phase !== "MERGED") {
        filter.$or = [{ "development.eventAt": null }, { "development.eventAt": { $lt: eventAt } }];
        if (phase === "CLOSED") {
            filter.$or.push({ "development.eventAt": eventAt, "development.phase": { $in: ["OPEN","APPROVED","CHANGES_REQUESTED"] } });
        } else if (phase === "APPROVED" || phase === "CHANGES_REQUESTED") {
            filter.$or.push({ "development.eventAt": eventAt, "development.phase": "OPEN" });
        }
    }
    await Task.updateOne(filter, { $set: { status, "development.phase": phase, "development.pull": pull,
        "development.eventAt": eventAt, "development.commit": payload.pull_request.head.sha }, $inc: { __v: 1 } });
}

