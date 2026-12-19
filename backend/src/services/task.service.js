import { sendMail, site, mailReady } from "./mail.js";
import { record, Activity } from "../models/workspace.js";
import ProjectFile from "../models/projectfile.models.js";
import Task from "../models/task.models.js";
import Project from "../models/project.models.js";
import ProjectMember from "../models/projectmember.models.js";
import User from "../models/user.models.js";

async function prepareInvite(email, role, project) {
    if (!["OWNER", "ADMIN"].includes(role)) throw new Error("Only admins and owners can invite by email");
    if (!mailReady()) throw new Error("Email delivery is not configured. Ask the administrator to configure the sender.");
    if (typeof email !== "string" || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
        throw new Error("Enter a valid email address");
    }
    const inviteEmail = email.trim().toLowerCase();
    const account = await User.findOne({ email: inviteEmail });
    if (account && await ProjectMember.exists({ project, user: account._id })) {
        return { assignedTo: account._id, inviteEmail: null, inviteUntil: null };
    }
    return { assignedTo: null, inviteEmail, inviteUntil: new Date(Date.now() + 7 * 86400000) };
}

async function notify(task, recipient) {
    const pending = !!task.inviteEmail;
    const sent = await sendMail(recipient, pending ? "ProjectFlow | Task invitation" : "ProjectFlow | New assignment",
        pending ? "You have been invited to join a project and take a task. Sign in or register with this email address at " +
            site() + "/login. Verify your email in Settings, then open Inbox to accept within seven days."
            : "A task has been assigned to you. View it at " + site() + "/tasks?projectId=" + task.project);
    return { ...task.toObject(), delivery: sent ? (pending ? "invited" : "assigned") : "failed" };
}

const createTask = async ({
    projectId,
    userId,
    title,
    description,
    assignedTo,
    inviteEmail,
    status,
    priority,
    dueDate
}) => {
    const project = await Project.findById(projectId);

    if (!project) {
        throw new Error("Project not found");
    }

    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw new Error(
            "You are not a member of this project"
        );
    }

    if (membership.role === "VIEWER") {
        throw new Error(
            "You do not have permission to create tasks"
        );
    }

    // If a user is assigned, make sure they belong
    // to the same project.
    if (assignedTo) {
        const assignedUser = await ProjectMember.findOne({
            project: projectId,
            user: assignedTo
        });

        if (!assignedUser) {
            throw new Error(
                "Assigned user is not a member of this project"
            );
        }

        // Only OWNER/ADMIN can assign a task to someone OTHER than
        // themselves. Regular members can only self-assign.
        if (
            String(assignedTo) !== String(userId) &&
            !["OWNER", "ADMIN"].includes(membership.role)
        ) {
            throw new Error(
                "Only an owner or admin can assign tasks to other members"
            );
        }
    }

    const invitation = inviteEmail ? await prepareInvite(inviteEmail, membership.role, projectId) : {};
    const task = await Task.create({
        title,
        description,
        project: projectId,
        createdBy: userId,
        assignedTo: assignedTo || null,
        ...invitation,
        status: status || "TODO",
        priority: priority || "MEDIUM",
        dueDate: dueDate || null
    });

    await record(projectId, userId, "Created " + task.title, { task: task._id });
    return inviteEmail ? notify(task, inviteEmail.trim().toLowerCase()) : task;
};


const getProjectTasks = async ({
    projectId,
    userId
}) => {
    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw new Error(
            "You are not a member of this project"
        );
    }

    const tasks = await Task.find({
        project: projectId
    })
        .populate("createdBy", "-password")
        .populate("assignedTo", "-password")
        .sort({ createdAt: -1 });

    return tasks;
};


const getTaskById = async ({
    taskId,
    userId
}) => {
    const task = await Task.findById(taskId)
        .populate("createdBy", "-password")
        .populate("assignedTo", "-password");

    if (!task) {
        throw new Error("Task not found");
    }

    const membership = await ProjectMember.findOne({
        project: task.project,
        user: userId
    });

    if (!membership) {
        throw new Error(
            "You do not have access to this task"
        );
    }

    return task;
};


const updateTask = async ({
    taskId,
    userId,
    title,
    description,
    status,
    priority,
    checklist,
    inviteEmail,
    assignedTo,
    dueDate
}) => {
    const task = await Task.findById(taskId);

    if (!task) {
        throw new Error("Task not found");
    }

    const membership = await ProjectMember.findOne({
        project: task.project,
        user: userId
    });

    if (!membership) {
        throw new Error(
            "You are not a member of this project"
        );
    }

    if (membership.role === "VIEWER") {
        throw new Error(
            "You do not have permission to update tasks"
        );
    }

    if (inviteEmail) {
        Object.assign(task, await prepareInvite(inviteEmail, membership.role, task.project));
        assignedTo = undefined;
    } else if (assignedTo !== undefined) {
        if (task.inviteEmail && !["OWNER", "ADMIN"].includes(membership.role)) {
            throw new Error("Only an owner or admin can replace an invitation");
        }
        task.inviteEmail = null;
        task.inviteUntil = null;
    }
    if (assignedTo !== undefined && assignedTo !== null) {
        const assignedUser = await ProjectMember.findOne({
            project: task.project,
            user: assignedTo
        });

        if (!assignedUser) {
            throw new Error(
                "Assigned user is not a member of this project"
            );
        }

        // Only OWNER/ADMIN can assign a task to someone OTHER than
        // themselves. Regular members can only self-assign.
        if (
            String(assignedTo) !== String(userId) &&
            !["OWNER", "ADMIN"].includes(membership.role)
        ) {
            throw new Error(
                "Only an owner or admin can assign tasks to other members"
            );
        }
    }

    if (title !== undefined) task.title = title;
    if (description !== undefined) {
        task.description = description;
    }
    if (task.development && status !== undefined && status !== task.status &&
        (status === "COMPLETED" || task.development.phase === "MERGED")) {
        throw new Error("GitHub manages completion for linked tasks. Merge the pull request to complete this task.");
    }
    if (status !== undefined) task.status = status;
    if (priority !== undefined) task.priority = priority;
    if (assignedTo !== undefined) {
        task.assignedTo = assignedTo;
    }
    if (dueDate !== undefined) {
        if (task.repeat && !dueDate) throw new Error("Turn off recurrence before clearing the deadline.");
        if (task.start && dueDate && new Date(dueDate).toISOString().slice(0,10) < task.start)
            throw new Error("The deadline precedes the planned start.");
        task.dueDate = dueDate;
        if (task.isModified("dueDate")) task.repeatDay = undefined;
    }

    if (checklist !== undefined) {
        if (!Array.isArray(checklist) || checklist.length > 100) throw new Error("Maximum 100 subtasks");
        task.checklist = checklist.map(({ label, done }) => ({ label, done: Boolean(done) }));
    }
    await task.save();
    await record(task.project, userId, "Updated " + task.title + " - " + task.status, { task: task._id });

    return inviteEmail ? notify(task, inviteEmail.trim().toLowerCase()) : task;
};


const deleteTask = async ({
    taskId,
    userId
}) => {
    const task = await Task.findById(taskId);

    if (!task) {
        throw new Error("Task not found");
    }

    const membership = await ProjectMember.findOne({
        project: task.project,
        user: userId
    });

    if (!membership) {
        throw new Error(
            "You are not a member of this project"
        );
    }

    if (!["OWNER", "ADMIN"].includes(membership.role)) {
        throw new Error(
            "You do not have permission to delete tasks"
        );
    }

    await ProjectFile.updateMany({ task: taskId }, { $unset: { task: 1 } });
    await Task.findByIdAndDelete(taskId);
    await Task.updateMany({ project: task.project, dependencies: taskId },
        { $pull: { dependencies: taskId }, $inc: { __v: 1 } });
    await Activity.deleteMany({ task: taskId, comment: true });
    await record(task.project, userId, "Deleted " + task.title);

    return task;
};


export {
    createTask,
    getProjectTasks,
    getTaskById,
    updateTask,
    deleteTask
};
