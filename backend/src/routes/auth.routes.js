import User from "../models/user.models.js";
import { uploadProjectFile } from "../middlewares/project-file.middlewares.js";
import { uploadBufferToCloudinary, deleteFromCloudinary } from "../utils/cloudinary.js";
import { Router } from "express";
import {
    editProfile, editPassword,
    register,
    login,
    getCurrentUser,
    logout,
    refreshAccessToken
} from "../controllers/auth.controllers.js";

import { verifyJWT } from "../middlewares/auth.middlewares.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/refresh-token", refreshAccessToken);
router.post("/avatar", verifyJWT, uploadProjectFile, async (req, res) => {
    const { mimetype, buffer } = req.file;
    if (!["image/png", "image/jpeg"].includes(mimetype) || buffer.length > 2097152) {
        return res.status(400).json({ message: "Choose a PNG or JPEG up to 2 MB." });
    }
    const upload = await uploadBufferToCloudinary(buffer, { folder: "project-camp/avatars", resourceType: "image" });
    const previous = await User.findByIdAndUpdate(req.user._id, {
        avatar: upload.secure_url, avatarKey: upload.public_id
    }).select("+avatarKey");
    if (previous?.avatarKey) await deleteFromCloudinary({ storageKey: previous.avatarKey, resourceType: "image" });
    res.json({ avatar: upload.secure_url });
});
router.patch("/me", verifyJWT, editProfile);
router.patch("/password", verifyJWT, editPassword);
router.get("/me", verifyJWT, getCurrentUser);
router.post("/logout", verifyJWT, logout);
export default router;