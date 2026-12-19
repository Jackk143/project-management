import { GuestInvite, Invitation, Activity } from "../models/workspace.js";
import Task from "../models/task.models.js";
import ProjectFile from "../models/projectfile.models.js";
import { deleteFromCloudinary } from "../utils/cloudinary.js";
import Project from "../models/project.models.js";
import ProjectMember from "../models/projectmember.models.js";

function calendarDate(value) {
    if (value == null || value === "") return null;
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.startsWith("0000") || !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value) {
        throw Object.assign(new Error("Enter a valid calendar date in YYYY-MM-DD format."), { statusCode: 400 });
    }
    return value;
}

function schedule(start, end) {
    const startDate = calendarDate(start);
    const endDate = calendarDate(end);
    if (startDate && endDate && startDate > endDate) {
        throw Object.assign(new Error("End date cannot be before start date."), { statusCode: 400 });
    }
    return { startDate, endDate };
}

const createProject = async ({ name, description, userId, startDate, endDate }) => {
    const project = await Project.create({
        name,
        description,
        ...schedule(startDate, endDate),
        owner: userId
    });

    await ProjectMember.create({
        project: project._id,
        user: userId,
        role: "OWNER"
    });

    return project;
};


const getUserProjects = async (userId) => {
    const memberships = await ProjectMember.find({
        user: userId
    }).populate("project");

    return memberships.filter(item => item.project).map((membership) => ({
        project: membership.project,
        role: membership.role
    }));
};


const getProjectById = async ({ projectId, userId }) => {
    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    }).populate("project");

    if (!membership) {
        throw new Error("Project not found or access denied");
    }

    return {
        project: membership.project,
        role: membership.role
    };
};


const updateProject = async ({
    projectId,
    userId,
    name,
    description,
    status,
    startDate,
    endDate
}) => {
    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw new Error("Project not found or access denied");
    }

    if (!["OWNER", "ADMIN"].includes(membership.role)) {
        throw new Error(
            "You do not have permission to update this project"
        );
    }

    const project = await Project.findById(projectId);
    if (!project) throw Object.assign(new Error("Project not found"), { statusCode: 404 });
    const dates = schedule(
        startDate === undefined ? project.startDate : startDate,
        endDate === undefined ? project.endDate : endDate
    );
    project.set(dates);
    if (name !== undefined) project.name = name;
    if (description !== undefined) project.description = description;
    if (status !== undefined) project.status = status;
    return project.save();
};


const deleteProject = async ({ projectId, userId }) => {
    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw new Error("Project not found or access denied");
    }

    if (membership.role !== "OWNER") {
        throw new Error(
            "Only the project owner can delete the project"
        );
    }

    // Keep the owner and project available for retries after a storage failure.
    const scope = { project: projectId };
    const files = await ProjectFile.find(scope);
    for (const file of files) {
        await deleteFromCloudinary(file);
        await ProjectFile.deleteOne({ _id: file._id });
    }
    await GuestInvite.deleteMany(scope);
    await Invitation.deleteMany(scope);
    await Activity.deleteMany(scope);
    await Task.deleteMany(scope);
    await ProjectMember.deleteMany({ ...scope, role: { $ne: "OWNER" } });
    const project = await Project.findByIdAndDelete(projectId);
    await ProjectMember.deleteMany(scope);
    return project;
};


export {
    createProject,
    getUserProjects,
    getProjectById,
    updateProject,
    deleteProject
};