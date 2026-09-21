import ProjectMember from "../models/projectmember.models.js";
import User from "../models/user.models.js";
import Project from "../models/project.models.js";

const addMember = async ({
    projectId,
    userId,
    role = "MEMBER"
}) => {
    const project = await Project.findById(projectId);

    if (!project) {
        throw new Error("Project not found");
    }

    const user = await User.findById(userId);

    if (!user) {
        throw new Error("User not found");
    }

    if (role === "OWNER") {
        throw new Error("Cannot add another owner");
    }

    const existingMember = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (existingMember) {
        throw new Error("User is already a member of this project");
    }

    const membership = await ProjectMember.create({
        project: projectId,
        user: userId,
        role
    });

    return membership.populate("user", "-password");
};


const getProjectMembers = async (projectId) => {
    const members = await ProjectMember.find({
        project: projectId
    })
        .populate("user", "-password")
        .sort({ createdAt: 1 });

    return members;
};


const updateMemberRole = async ({
    projectId,
    userId,
    role
}) => {
    if (role === "OWNER") {
        throw new Error("Cannot assign OWNER role");
    }

    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw new Error("Project member not found");
    }

    if (membership.role === "OWNER") {
        throw new Error("Owner role cannot be changed");
    }

    membership.role = role;

    await membership.save();

    return membership.populate("user", "-password");
};


const removeMember = async ({
    projectId,
    userId
}) => {
    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw new Error("Project member not found");
    }

    if (membership.role === "OWNER") {
        throw new Error("Project owner cannot be removed");
    }

    await ProjectMember.deleteOne({
        _id: membership._id
    });

    return membership;
};


export {
    addMember,
    getProjectMembers,
    updateMemberRole,
    removeMember
};