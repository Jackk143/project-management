import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200
        },

        description: {
            type: String,
            trim: true,
            maxlength: 2000
        },

        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            index: true,
            required: true
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        assignedTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        status: {
            type: String,
            enum: [
                "TODO",
                "IN_PROGRESS",
                "IN_REVIEW",
                "COMPLETED"
            ],
            default: "TODO"
        },

        priority: {
            type: String,
            enum: [
                "LOW",
                "MEDIUM",
                "HIGH",
                "URGENT"
            ],
            default: "MEDIUM"
        },

        checklist: [{ label: { type: String, trim: true, required: true, maxlength: 200 }, done: Boolean }],
        inviteEmail: { type: String, lowercase: true, trim: true },
        inviteUntil: Date,
        remindedFor: Date,
        dueDate: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

const Task = mongoose.model("Task", taskSchema);

export default Task;