import {
    addMember as addMemberService,
    getProjectMembers,
    updateMemberRole as updateMemberRoleService,
    removeMember as removeMemberService
} from "../services/project-member.service.js";


const addMember = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { userId, identifier, role } = req.body;

        if (!userId && !identifier) {
            return res.status(400).json({
                success: false,
                message: "Email or username is required"
            });
        }

        const member = await addMemberService({
            projectId,
            userId,
            identifier,
            invite: true,
            role
        });

        return res.status(201).json({
            success: true,
            message: "Invitation sent",
            data: member
        });

    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.code === 11000 ? "Invitation already pending" : error.message
        });
    }
};


const getMembers = async (req, res) => {
    try {
        const { projectId } = req.params;

        const members = await getProjectMembers(projectId);

        return res.status(200).json({
            success: true,
            data: members
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.code === 11000 ? "Invitation already pending" : error.message
        });
    }
};


const updateMemberRole = async (req, res) => {
    try {
        const { projectId, userId } = req.params;
        const { role } = req.body;

        const allowedRoles = [
            "ADMIN",
            "MEMBER",
            "VIEWER"
        ];

        if (!allowedRoles.includes(role)) {
            return res.status(400).json({
                success: false,
                message: "Invalid role"
            });
        }

        const member = await updateMemberRoleService({
            projectId,
            userId,
            role
        });

        return res.status(200).json({
            success: true,
            message: "Member role updated successfully",
            data: member
        });

    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.code === 11000 ? "Invitation already pending" : error.message
        });
    }
};


const removeMember = async (req, res) => {
    try {
        const { projectId, userId } = req.params;

        await removeMemberService({
            projectId,
            userId
        });

        return res.status(200).json({
            success: true,
            message: "Member removed successfully"
        });

    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.code === 11000 ? "Invitation already pending" : error.message
        });
    }
};


export {
    addMember,
    getMembers,
    updateMemberRole,
    removeMember
};