import { Router } from "express";
import { chatWithAgent } from "../controllers/agent.controllers.js";
import { verifyJWT } from "../middlewares/auth.middlewares.js";

const router = Router();

router.post("/chat", verifyJWT, chatWithAgent);

export default router;