import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import User from "../models/user.models.js";

const registerUser = async ({ username, email, password, name }) => {
    validatePassword(password);
    if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
        throw new Error("Enter a valid email address");
    }
    validateProfile(name, username);
    const existingUser = await User.findOne({
        $or: [{ email }, { username }]
    });

    if (existingUser) {
        throw new Error("User with this email or username already exists");
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
        username,
        email,
        password: hashedPassword,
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
