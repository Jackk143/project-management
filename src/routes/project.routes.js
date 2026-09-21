import { Router } from "express";

import {
    createProject,
    getProjects,
    getProject,
    updateProject,
    deleteProject
} from "../controllers/project.controllers.js";

import { verifyJWT } from "../middlewares/auth.middlewares.js";

const router = Router();

router.post(
    "/",
    verifyJWT,
    createProject
);

router.get(
    "/",
    verifyJWT,
    getProjects
);

router.get(
    "/:projectId",
    verifyJWT,
    getProject
);

router.patch(
    "/:projectId",
    verifyJWT,
    updateProject
);

router.delete(
    "/:projectId",
    verifyJWT,
    deleteProject
);

export default router;