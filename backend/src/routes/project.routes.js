import { Router } from "express";
import planning from "./planning.js";

import {
    createProject,
    getProjects,
    getProject,
    updateProject,
    deleteProject
} from "../controllers/project.controllers.js";

import {
    verifyJWT,
    requireProjectRole
} from "../middlewares/auth.middlewares.js";

import { getDashboard } from "../services/dashboard.service.js";

const router = Router();
router.use("/:projectId/planning", verifyJWT, planning);

router.get("/dashboard", verifyJWT, async (req, res) => {
    res.json(await getDashboard(req.user._id));
});

// No requireProjectRole here — a user isn't a member of a project
// until AFTER it's created, so there's nothing to check yet.
router.post(
    "/",
    verifyJWT,
    createProject
);

// No :projectId in this route — it lists the CALLER's own projects.
router.get(
    "/",
    verifyJWT,
    getProjects
);

router.get(
    "/:projectId",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN", "MEMBER", "VIEWER"),
    getProject
);

router.patch(
    "/:projectId",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN"),
    updateProject
);

router.delete(
    "/:projectId",
    verifyJWT,
    requireProjectRole("OWNER"),
    deleteProject
);

export default router;
