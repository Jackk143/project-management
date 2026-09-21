import Project from "../models/project.models.js";
import ProjectMember from "../models/projectmember.models.js";

const createProject = async ({ name, description, userId }) => {
    const project = await Project.create({
        name,
        description,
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

    return memberships.map((membership) => ({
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
    status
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

    const project = await Project.findByIdAndUpdate(
        projectId,
        {
            ...(name !== undefined && { name }),
            ...(description !== undefined && { description }),
            ...(status !== undefined && { status })
        },
        {
            new: true,
            runValidators: true
        }
    );

    return project;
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

    const project = await Project.findByIdAndDelete(projectId);

    await ProjectMember.deleteMany({
        project: projectId
    });

    return project;
};


export {
    createProject,
    getUserProjects,
    getProjectById,
    updateProject,
    deleteProject
};