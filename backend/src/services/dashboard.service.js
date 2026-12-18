import ProjectMember from "../models/projectmember.models.js";
import Task from "../models/task.models.js";
import { getUserProjects } from "./project.service.js";

export async function getDashboard(userId) {
    const projects = await getUserProjects(userId);
    const scope = { project: { $in: projects.map(({ project }) => project._id) } };
    const [users, [summary]] = await Promise.all([
        ProjectMember.distinct("user", scope),
        Task.aggregate([
            { $match: scope },
            { $facet: {
                totals: [{ $group: {
                    _id: null,
                    count: { $sum: 1 },
                    completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } }
                } }],
                upcoming: [
                    { $match: { status: { $ne: "COMPLETED" } } },
                    { $addFields: { undated: { $eq: ["$dueDate", null] } } },
                    { $sort: { undated: 1, dueDate: 1, _id: 1 } },
                    { $limit: 3 },
                    { $project: { title: 1, dueDate: 1, priority: 1 } }
                ]
            } }
        ])
    ]);
    const { count = 0, completed = 0 } = summary.totals[0] || {};
    return { projects, count, completed, memberCount: users.length, upcoming: summary.upcoming };
}
