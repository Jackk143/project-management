import { Router } from "express";
import {
    register,
    login,
    getCurrentUser,
    logout
} from "../controllers/auth.controllers.js";

import { verifyJWT } from "../middlewares/auth.middlewares.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", verifyJWT, getCurrentUser);
router.post("/logout", logout);
export default router;