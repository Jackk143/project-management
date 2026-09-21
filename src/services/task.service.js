import Task from "../models/task.models.js";
import Project from "../models/project.models.js";
import ProjectMember from "../models/projectmember.models.js";
import User from "../models/user.models.js";

const createTask = async ({
    projectId,
    userId,
    title,
    description,
    assignedTo,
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
    }

    const task = await Task.create({
        title,
        description,
        project: projectId,
        createdBy: userId,
        assignedTo: assignedTo || null,
        priority: priority || "MEDIUM",
        dueDate: dueDate || null
    });

    return task;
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
    }

    if (title !== undefined) task.title = title;
    if (description !== undefined) {
        task.description = description;
    }
    if (status !== undefined) task.status = status;
    if (priority !== undefined) task.priority = priority;
    if (assignedTo !== undefined) {
        task.assignedTo = assignedTo;
    }
    if (dueDate !== undefined) {
        task.dueDate = dueDate;
    }

    await task.save();

    return task;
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

    await Task.findByIdAndDelete(taskId);

    return task;
};


export {
    createTask,
    getProjectTasks,
    getTaskById,
    updateTask,
    deleteTask
};