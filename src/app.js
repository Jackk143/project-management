import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import authRoutes from "./routes/auth.routes.js";
import projectRoutes from "./routes/project.routes.js";
import projectMemberRoutes from "./routes/project-member.routes.js";
import projectFileRoutes from "./routes/project-file.routes.js";
import taskRoutes from "./routes/task.routes.js";
import agentRoutes from "./routes/agent.routes.js";


import { errorHandler } from "./middlewares/error.middlewares.js";

const app = express();

app.use(
    cors({
        origin: "http://localhost:5173",
        credentials: true
    })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Backend is running"
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/projects", projectMemberRoutes);
app.use("/api/projects", projectFileRoutes);
app.use("/api", taskRoutes);
app.use("/api/agent", agentRoutes);

app.use(errorHandler);

export default app;