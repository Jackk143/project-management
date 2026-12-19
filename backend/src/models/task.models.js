import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200
        },

        githubIssue: {
            type: new mongoose.Schema({
                repo: Number, number: Number, updated: Date, state: String, title: String
            }, { _id: false })
        },
        sprint: mongoose.Schema.Types.ObjectId,
        milestone: mongoose.Schema.Types.ObjectId,
        dependencies: [mongoose.Schema.Types.ObjectId],
        start: String,
        rank: Number,
        repeat: { type: String, enum: ["daily", "weekly", "monthly"] },
        repeatDay: Number,
        nextTask: mongoose.Schema.Types.ObjectId,
        timeLogs: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, minutes: Number, date: String, note: String }],
        development: {
            type: new mongoose.Schema({
                repo: Number, branch: String, base: String, ready: Boolean,
                pull: Number, eventAt: Date, phase: String, commit: String
            }, { _id: false })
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
        timestamps: true,
        optimisticConcurrency: true
    }
);

taskSchema.index({ "development.branch": 1 }, { sparse: true });
taskSchema.index({ project: 1, "githubIssue.repo": 1, "githubIssue.number": 1 }, {
    unique: true, partialFilterExpression: { "githubIssue.number": { $exists: true } }
});
const Task = mongoose.model("Task", taskSchema);

export default Task;
