import { Router } from "express";

import {
    createTask,
    getTasks,
    getTask,
    updateTask,
    deleteTask
} from "../controllers/task.controllers.js";

import {
    verifyJWT,
    requireProjectRole
} from "../middlewares/auth.middlewares.js";

const router = Router();

router.post(
    "/projects/:projectId/tasks",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN", "MEMBER"),
    createTask
);

router.get(
    "/projects/:projectId/tasks",
    verifyJWT,
    requireProjectRole("OWNER", "ADMIN", "MEMBER", "VIEWER"),
    getTasks
);

// :taskId routes below have no :projectId in the URL, so requireProjectRole
// can't run here — the service layer looks up the task's project first,
// then checks membership/role from there instead.
router.get(
    "/:taskId",
    verifyJWT,
    getTask
);

router.patch(
    "/:taskId",
    verifyJWT,
    updateTask
);

router.delete(
    "/:taskId",
    verifyJWT,
    deleteTask
);

export default router;