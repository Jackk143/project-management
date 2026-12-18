import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        username: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            minlength: 3,
            maxlength: 30
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        password: {
            type: String,
            required: true,
            minlength: 6
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        avatarKey: { type: String, select: false },
        avatar: {
            type: String,
            default: null
        },

        emailVerified: { type: Boolean, default: false },
        verifyHash: { type: String, select: false },
        verifyUntil: { type: Date, select: false },
        resetHash: { type: String, select: false },
        resetUntil: { type: Date, select: false },
        sessionVersion: { type: Number, default: 0 },
        refreshToken: {
            select: false,
            type: String,
            default: null
        }
    },
    {
        timestamps: true
    }
);

const User = mongoose.model("User", userSchema);

export default User;