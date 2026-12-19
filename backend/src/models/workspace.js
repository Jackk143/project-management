import mongoose from "mongoose";

const ref = model => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true });
const invite = new mongoose.Schema({
    project: ref("Project"), user: ref("User"),
    role: { type: String, enum: ["ADMIN", "MEMBER", "VIEWER"], required: true }
}, { timestamps: true });
invite.index({ project: 1, user: 1 }, { unique: true });
export const Invitation = mongoose.model("Invitation", invite);

const event = new mongoose.Schema({
    project: ref("Project"), actor: ref("User"), text: String,
    task: { type: mongoose.Schema.Types.ObjectId, ref: "Task" },
    comment: Boolean, mentions: [String], seen: [mongoose.Schema.Types.ObjectId]
}, { timestamps: true });
event.index({ project: 1, createdAt: -1 });
export const Activity = mongoose.model("Activity", event);

export function record(project, actor, text, extra = {}) {
    return Activity.create({ project, actor, text, seen: [actor], ...extra });
}

const guest = new mongoose.Schema({
    project: ref("Project"),
    email: { type: String, required: true },
    role: { type: String, enum: ["ADMIN", "MEMBER", "VIEWER"], required: true },
    digest: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true, expires: 0 }
});
guest.index({ project: 1, email: 1 }, { unique: true });
export const GuestInvite = mongoose.model("GuestInvite", guest);
