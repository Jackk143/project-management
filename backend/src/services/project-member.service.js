import ProjectMember from "../models/projectmember.models.js";
import { deliverMail, sendMail, site } from "./mail.js";
import { randomBytes, createHash } from "node:crypto";
import { GuestInvite, Invitation } from "../models/workspace.js";
import Task from "../models/task.models.js";
import User from "../models/user.models.js";
import Project from "../models/project.models.js";

const addMember = async ({
    projectId,
    userId,
    identifier,
    invite = false,
    role = "MEMBER"
}) => {
    const project = await Project.findById(projectId);

    if (!project) {
        throw new Error("Project not found");
    }

    if (!["ADMIN", "MEMBER", "VIEWER"].includes(role)) {
        throw new Error("Invalid member role");
    }
    const lookup = typeof identifier === "string" ? identifier.trim() : "";
    if (!lookup && typeof userId !== "string") throw new Error("Enter an email or username");
    const user = lookup
        ? await User.findOne(lookup.includes("@")
            ? { email: lookup.toLowerCase() }
            : { username: lookup })
        : await User.findById(userId);

    if (invite && !user && lookup.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lookup)) {
        const email = lookup.toLowerCase();
        const token = randomBytes(32).toString("hex");
        const digest = createHash("sha256").update(token).digest("hex");
        const expiresAt = new Date(Date.now() + 7 * 86400000);
        const invitation = await GuestInvite.findOneAndUpdate({ project: projectId, email },
            { $set: { digest, expiresAt, role } }, { upsert: true, returnDocument: "after" });
        const link = site() + "/join#" + token;
        const { sent, reason } = await deliverMail(email, "ProjectFlow | Join a project",
            "You are invited to join " + project.name + " as " + role +
            ". Create your account and review the invitation within seven days: " + link);
        return { _id: invitation._id, email, role, link, sent, reason, expiresAt };
    }
    if (!user) {
        throw new Error("User not found");
    }

    userId = user._id;

    const existingMember = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (existingMember) {
        throw new Error("User is already a member of this project");
    }

    const membership = await (invite ? Invitation : ProjectMember).create({
        project: projectId,
        user: userId,
        role
    });

    if (invite && user.emailVerified) {
        await sendMail(user.email, "Project invitation", "Review your invitation at " + site() + "/inbox");
    }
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

    const updated = await ProjectMember.findOneAndUpdate(
        { _id: membership._id, role: { $ne: "OWNER" } }, { role }, { returnDocument: "after", runValidators: true }
    );
    if (!updated) throw new Error("Membership changed. Reload before editing.");
    return updated.populate("user", "-password");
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

    const removed = await ProjectMember.deleteOne({ _id: membership._id, role: { $ne: "OWNER" } });
    if (!removed.deletedCount) throw new Error("Membership changed. Reload before editing.");

    await Task.updateMany({ project: projectId, assignedTo: userId }, { $set: { assignedTo: null } });
    return membership;
};


export {
    addMember,
    getProjectMembers,
    updateMemberRole,
    removeMember
};
