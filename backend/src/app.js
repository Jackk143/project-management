import github, { webhook } from "./routes/github.js";
import { mailReady } from "./services/mail.js";
import recovery from "./routes/recovery.js";
import workspace from "./routes/workspace.js";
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
        origin: (process.env.FRONTEND_URL || "http://localhost:5173").split(",").map(url => url.trim()),
        credentials: true
    })
);

app.disable("x-powered-by");
app.use((req, res, next) => {
    const origin = req.get("Origin");
    const allowed = (process.env.FRONTEND_URL || "http://localhost:5173").split(",").map(url => url.trim());
    if (origin && !["GET","HEAD","OPTIONS"].includes(req.method) && !allowed.includes(origin)) {
        return res.status(403).json({ message: "Unexpected browser origin" });
    }
    next();
});
app.post("/api/github/webhook", express.raw({ type: "application/json", limit: "5mb", inflate: false }), webhook);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Backend is running", emailConfigured: mailReady()
    });
});

app.use("/api/github", github);
app.use("/api/auth", authRoutes);
app.use("/api/recovery", recovery);
app.use("/api/projects", projectRoutes);
app.use("/api/projects", projectMemberRoutes);
app.use("/api/projects", projectFileRoutes);
app.use("/api/workspace", workspace);
app.use("/api", taskRoutes);
app.use("/api/agent", agentRoutes);

if (process.env.SERVE_UI === "true") {
    app.use("/api", (_, res) => res.status(404).json({ message: "Unknown endpoint" }));
    app.use(express.static("dist"));
    app.get("/{*route}", (_, res) => res.sendFile("index.html", { root: "dist" }));
}

app.use(errorHandler);

export default app;
