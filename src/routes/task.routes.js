import { Router } from "express";

import {
    createTask,
    getTasks,
    getTask,
    updateTask,
    deleteTask
} from "../controllers/task.controllers.js";

import { verifyJWT } from "../middlewares/auth.middlewares.js";

const router = Router();

router.post(
    "/projects/:projectId/tasks",
    verifyJWT,
    createTask
);

router.get(
    "/projects/:projectId/tasks",
    verifyJWT,
    getTasks
);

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