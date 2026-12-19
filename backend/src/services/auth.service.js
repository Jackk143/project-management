import { sendMail } from "./mail.js";
import { randomInt, randomUUID, createHmac } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import User from "../models/user.models.js";

const pending = new Map();
const requests = new Map();
setInterval(() => {
    for (const [email, entry] of pending) if (entry.until <= Date.now()) pending.delete(email);
    for (const [ip, entry] of requests) if (entry.until <= Date.now()) requests.delete(ip);
}, 60000).unref();

function digest(email, code) {
    return createHmac("sha256", process.env.JWT_SECRET).update(email + ":" + code).digest("hex");
}

function guard(condition, message, statusCode = 400) {
    if (!condition) throw Object.assign(new Error(message), { statusCode });
}

const registerUser = async ({ username, email, password, name, otp }, ip) => {
    validatePassword(password);
    if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
        throw new Error("Enter a valid email address");
    }
    validateProfile(name, username);
    email = email.trim().toLowerCase();
    username = username.trim();
    guard(email.length <= 254 && !/[,;<>]/.test(email), "Enter a valid email address");
    if (otp !== undefined) {
        const entry = pending.get(email);
        guard(entry && entry.until > Date.now(), "Code expired. Request another code.");
        guard(entry.ready, "Wait for your email to arrive.");
        guard(typeof otp === "string" && /^\d{6}$/.test(otp), "Enter the six-digit code.");
        if (entry.hash !== digest(email, otp)) {
            if (--entry.remaining === 0) pending.delete(email);
            throw new Error(entry.remaining ? "Incorrect code. Try again." : "Too many attempts. Request another code.");
        }
        pending.delete(email);
    } else {
        const now = Date.now();
        const limit = requests.get(ip);
        guard(!limit || limit.until <= now || limit.count < 15, "Too many requests. Try again later.", 429);
        requests.set(ip, limit && limit.until > now ? { ...limit, count: limit.count + 1 } : { until: now + 600000, count: 1 });
    }
    const existingUser = await User.findOne({
        $or: [{ email }, { username }]
    });

    if (existingUser) {
        throw new Error("User with this email or username already exists");
    }

    if (otp === undefined) {
        const now = Date.now();
        const previous = pending.get(email);
        guard(!previous || previous.retry <= now, "Wait one minute before requesting another code.", 429);
        const code = randomInt(100000, 1000000).toString();
        const entry = { hash: digest(email, code), until: now + 600000, retry: now + 60000, remaining: 5, ready: false };
        pending.set(email, entry);
        const sent = await sendMail(email, "ProjectFlow | Verify your email",
            "Your ProjectFlow verification code is " + code + ". It expires in 10 minutes. Do not share this code.");
        if (!sent) {
            pending.delete(email);
            throw Object.assign(new Error("Could not send a code. Ask the administrator to check email delivery."), { statusCode: 503 });
        }
        entry.ready = true;
        return { verificationRequired: true };
    }
    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
        username,
        email,
        password: hashedPassword,
        emailVerified: true,
        name
    });

    return {
        id: user._id,
        username: user.username,
        email: user.email,
        name: user.name
    };
};

const generateTokens = (userId, version = 0) => {
    const accessToken = jwt.sign(
        { userId, version },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
    );

    const refreshToken = jwt.sign(
        { userId, version },
        process.env.REFRESH_TOKEN_SECRET,
        { jwtid: randomUUID(), expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || "10d" }
    );

    return { accessToken, refreshToken };
};

const loginUser = async ({ email, password }) => {
    if (typeof email !== "string" || typeof password !== "string") {
        throw new Error("Invalid email or password");
    }
    const user = await User.findOne({ email });

    if (!user) {
        throw new Error("Invalid email or password");
    }

    const isPasswordCorrect = await bcrypt.compare(
        password,
        user.password
    );

    if (!isPasswordCorrect) {
        throw new Error("Invalid email or password");
    }

    const { accessToken, refreshToken } = generateTokens(user._id, user.sessionVersion);

    // Store the refresh token so we can invalidate it on logout, and so
    // refreshAccessToken() below can confirm it's still the CURRENT one
    // (not one from a device that already logged out).
    user.refreshToken = refreshToken;
    await user.save();

    return {
        user: {
            id: user._id,
            _id: user._id,
            createdAt: user.createdAt,
            avatar: user.avatar,
            emailVerified: user.emailVerified,
            username: user.username,
            email: user.email,
            name: user.name
        },
        accessToken,
        refreshToken
    };
};

const refreshAccessToken = async (incomingRefreshToken) => {
    if (!incomingRefreshToken) {
        throw new Error("Refresh token is missing");
    }

    let decoded;
    try {
        decoded = jwt.verify(
            incomingRefreshToken,
            process.env.REFRESH_TOKEN_SECRET
        );
    } catch {
        throw new Error("Refresh token is invalid or expired");
    }

    const user = await User.findById(decoded.userId).select("+refreshToken");

    if (!user || (decoded.version ?? 0) !== user.sessionVersion || user.refreshToken !== incomingRefreshToken) {
        // Either the user doesn't exist anymore, or this token isn't the
        // one currently on file (e.g. they already logged out elsewhere).
        throw new Error("Refresh token is invalid or has been revoked");
    }

    const { accessToken, refreshToken } = generateTokens(user._id, user.sessionVersion);
    const rotated = await User.updateOne(
        { _id: user._id, refreshToken: incomingRefreshToken },
        { $set: { refreshToken } }
    );
    if (!rotated.matchedCount) throw new Error("Session expired");
    return { accessToken, refreshToken };
};

const logoutUser = async (userId) => {
    // Clearing this means the old refresh token can never be used again,
    // even if someone captured it before logout.
    await User.findByIdAndUpdate(userId, { $set: { refreshToken: null }, $inc: { sessionVersion: 1 } });
};

export {
    registerUser,
    loginUser,
    refreshAccessToken,
    logoutUser
};
function validateProfile(name, username) {
    if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
        throw new Error("Enter a name of up to 100 characters");
    }
    if (typeof username !== "string" || !/^[^@\s]{3,30}$/.test(username.trim())) {
        throw new Error("Use 3 to 30 characters without spaces or @ for your username");
    }
}

export function validatePassword(password) {
    if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72) {
        throw new Error("Use at least 8 characters and at most 72 bytes for your password");
    }
}

export async function updateProfile(id, { name, username }) {
    validateProfile(name, username);
    return User.findByIdAndUpdate(id, {
        $set: { name: name.trim(), username: username.trim() }
    }, { returnDocument: "after", runValidators: true }).select("name username email emailVerified avatar createdAt");
}

export async function changePassword(id, { currentPassword, newPassword }) {
    validatePassword(newPassword);
    const user = await User.findById(id);
    if (!user || typeof currentPassword !== "string" || !(await bcrypt.compare(currentPassword, user.password))) {
        throw new Error("Current password is incorrect");
    }
    if (currentPassword === newPassword) throw new Error("Choose a different password");
    const password = await bcrypt.hash(newPassword, 12);
    const result = await User.updateOne({ _id: id, password: user.password }, {
        $set: { password, refreshToken: null, resetHash: null }, $inc: { sessionVersion: 1 }
    });
    if (!result.matchedCount) throw new Error("Account changed. Sign in again.");
}
