import { Router } from "express";
import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import User from "../models/user.models.js";
import { mailReady, sendMail, site } from "../services/mail.js";
import { validatePassword } from "../services/auth.service.js";
import { verifyJWT } from "../middlewares/auth.middlewares.js";

const router = Router();
const digest = text => createHash("sha256").update(text).digest("hex");
const limits = new Map();
setInterval(() => limits.clear(), 600000).unref();
router.use((req, res, next) => {
    const count = (limits.get(req.ip) || 0) + 1;
    limits.set(req.ip, count);
    if (count > 20) return res.status(429).json({ message: "Try again in ten minutes." });
    next();
});
async function issue(user, kind) {
    const token = randomBytes(32).toString("hex");
    await User.updateOne({ _id: user._id }, { $set: {
        [kind + "Hash"]: digest(token), [kind + "Until"]: new Date(Date.now() + 1800000)
    } });
    return sendMail(user.email, kind === "verify" ? "Verify your email" : "Reset your password",
        "Open this link within 30 minutes: " + site() + "/account/" + kind + "#" + token);
}
router.post("/forgot", async ({ body }, res) => {
    if (!mailReady()) return res.status(503).json({ message: "Email delivery is not configured." });
    if (typeof body?.email !== "string" || !body.email.trim()) return res.status(400).json({ message: "Enter your account email." });
    const user = await User.findOne({ email: body.email });
    if (user) issue(user, "reset").catch(() => console.warn("Reset email failed"));
    res.json({ message: "If registered, check your email for a reset link." });
});
router.post("/send", verifyJWT, async ({ user }, res) => {
    if (user.emailVerified) return res.json({ message: "Already verified" });
    if (!mailReady() || !await issue(user, "verify")) {
        return res.status(503).json({ message: "Verification email unavailable. Check mail configuration." });
    }
    res.json({ message: "Check your email for a verification link." });
});
router.post("/:kind", async ({ params, body }, res) => {
    const { kind } = params;
    if (!["verify", "reset"].includes(kind) || typeof body.token !== "string") return res.sendStatus(400);
    const filter = { [kind + "Hash"]: digest(body.token), [kind + "Until"]: { $gt: new Date() } };
    const invalid = () => res.status(400).json({ message: "Link expired or already used." });
    if (!await User.exists(filter)) return invalid();
    const update = { $unset: { [kind + "Hash"]: 1, [kind + "Until"]: 1 } };
    if (kind === "reset") {
        try { validatePassword(body.password); }
        catch (error) { return res.status(400).json({ message: error.message }); }
        update.$set = { password: await bcrypt.hash(body.password, 12), refreshToken: null };
        update.$inc = { sessionVersion: 1 };
    } else update.$set = { emailVerified: true };
    if (!(await User.updateOne(filter, update)).matchedCount) return invalid();
    res.json({ message: kind === "reset" ? "Password updated. Sign in again." : "Email verified." });
});
export default router;
