import { Router } from "express";

import {
    addMember,
    getMembers,
    updateMemberRole,
    removeMember
} from "../controllers/project-member.controllers.js";

import {
    verifyJWT,
    requireProjectRole
} from "../middlewares/auth.middlewares.js";

const router = Router();

router.post(
    "/:projectId/members",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN"),
    addMember
);

router.get(
    "/:projectId/members",
    verifyJWT,
    requireProjectRole(
        "OWNER",
        "ADMIN",
        "MEMBER",
        "VIEWER"
    ),
    getMembers
);

router.patch(
    "/:projectId/members/:userId",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN"),
    updateMemberRole
);

router.delete(
    "/:projectId/members/:userId",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN"),
    removeMember
);

export default router;