import { Router } from "express";

import {
    createProjectFile,
    getProjectFiles,
    deleteProjectFile,
    downloadProjectFile
} from "../controllers/project-file.controllers.js";

import {
    verifyJWT,
    requireProjectRole
} from "../middlewares/auth.middlewares.js";

import { uploadProjectFile } from "../middlewares/project-file.middlewares.js";

const router = Router();

router.post(
    "/:projectId/files",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN"),
    uploadProjectFile,
    createProjectFile
);

router.get(
    "/:projectId/files",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN", "MEMBER", "VIEWER"),
    getProjectFiles
);

router.get(
    "/:projectId/files/:fileId/download",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN", "MEMBER", "VIEWER"),
    downloadProjectFile
);

router.delete(
    "/:projectId/files/:fileId",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN", "MEMBER", "VIEWER"),
    deleteProjectFile
);

export default router;
