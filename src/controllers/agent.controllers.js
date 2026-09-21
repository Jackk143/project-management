import ProjectMember from "../models/projectmember.models.js";
import { agentService } from "../services/agent.service.js";

const chatWithAgent = async (req, res, next) => {
    try {
        const { message, projectId } = req.body;

        if (!message || !message.trim()) {
            return res.status(400).json({
                success: false,
                message: "Message is required"
            });
        }

        if (!projectId) {
            return res.status(400).json({
                success: false,
                message: "Project ID is required"
            });
        }

        const membership = await ProjectMember.findOne({
            project: projectId,
            user: req.user._id
        });

        if (!membership) {
            return res.status(403).json({
                success: false,
                message: "You are not a member of this project"
            });
        }

        const token =
            req.cookies?.accessToken ||
            req.headers.authorization?.replace("Bearer ", "");

        const response = await agentService({
            message,
            projectId,
            token
        });

        return res.status(200).json({
            success: true,
            data: response
        });
    } catch (error) {
        next(error);
    }
};

export { chatWithAgent };