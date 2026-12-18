import jwt from "jsonwebtoken";
import User from "../models/user.models.js";
import ProjectMember from "../models/projectmember.models.js";

const verifyJWT = async (req, res, next) => {
    try {
        const token =
            req.cookies?.accessToken ||
            req.headers.authorization?.replace("Bearer ", "");

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized: token is missing"
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const user = await User.findById(decoded.userId).select(
            "-password"
        );

        if (!user || (decoded.version ?? 0) !== (user.sessionVersion ?? 0)) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized: user not found"
            });
        }

        req.user = user;

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized: invalid or expired token"
        });
    }
};


const requireProjectRole = (...allowedRoles) => {
    return async (req, res, next) => {
        try {
            const projectId = req.params.projectId;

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

            if (!allowedRoles.includes(membership.role)) {
                return res.status(403).json({
                    success: false,
                    message: "You do not have permission to perform this action"
                });
            }

            req.projectMembership = membership;

            next();

        } catch (error) {
            next(error);
        }
    };
};


export {
    verifyJWT,
    requireProjectRole
};
