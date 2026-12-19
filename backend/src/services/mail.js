import nodemailer from "nodemailer";
import axios from "axios";
import Task from "../models/task.models.js";
import Member from "../models/projectmember.models.js";

export const site = () => (process.env.FRONTEND_URL || "http://localhost:5173").split(",")[0].trim();

export const provider = () => process.env.MAIL_PROVIDER?.trim().toLowerCase() || "resend";
const gmailUser = () => process.env.GMAIL_USER?.trim() || "";
const gmailPassword = () => process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "") || "";
const addressPattern = /^[^<>@\s,;]+@[^<>@\s,;]+\.[^<>@\s,;]+$/;

export function gmailTransport() {
    return nodemailer.createTransport({
        host: "smtp.gmail.com", port: 465, secure: true,
        auth: { user: gmailUser(), pass: gmailPassword() },
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
        disableFileAccess: true, disableUrlAccess: true
    });
}

export function mailIssues() {
    const issues = [];
    if (provider() === "gmail") {
        if (!addressPattern.test(gmailUser())) issues.push("Set GMAIL_USER to your Google email address");
        if (gmailPassword().length !== 16) issues.push("Set GMAIL_APP_PASSWORD to a 16-character Google App Password");
    } else if (provider() === "resend") {
        if (!process.env.RESEND_API_KEY?.trim()) issues.push("Missing RESEND_API_KEY");
        const sender = process.env.MAIL_FROM?.trim() || "";
        const address = sender.match(/<([^<>]+)>$/)?.[1] || sender;
        if (!addressPattern.test(address) || /[\r\n]/.test(sender)) issues.push("Set MAIL_FROM to a verified sender address");
    } else issues.push("Choose gmail or resend for MAIL_PROVIDER");
    try {
        const url = new URL(site());
        if (!["https:", "http:"].includes(url.protocol) || url.origin !== site()) throw new Error();
    } catch {
        issues.push("Set FRONTEND_URL to the browser origin without a trailing slash");
    }
    return issues;
}

export const mailReady = () => mailIssues().length === 0;

const escapeHtml = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

export function renderMail(subject, text) {
    const heading = escapeHtml(subject.replace(/^ProjectFlow \| /, ""));
    const body = text.split(/(https?:\/\/[^\s]+)/g).map(part => {
        if (!part.startsWith(site() + "/")) return escapeHtml(part);
        const href = escapeHtml(part.replace(/\.$/, ""));
        return '<a style="color:#254fc5;overflow-wrap:anywhere" href="' + href + '">' + href + '</a>' +
            (part.endsWith(".") ? "." : "");
    }).join("");
    return `<div style="background:#f3f6fb;padding:28px 12px;font:16px/1.6 Arial,sans-serif;color:#344866">
        <div style="max-width:520px;margin:auto;background:white;border:1px solid #dce3ed;border-radius:14px;padding:28px">
        <strong style="color:#254fc5">ProjectFlow</strong>
        <h1 style="font-size:23px;color:#142340">${heading}</h1>
        <p>${body}</p>
        <p style="border-top:1px solid #dce3ed;padding-top:16px;font-size:13px">If you were not expecting this email, you can ignore it.</p>
        </div></div>`;
}

export async function sendMail(to, subject, text) {
    return (await deliverMail(to, subject, text)).sent;
}

export async function deliverMail(to, subject, text) {
    if (!mailReady()) return { sent: false, reason: "Email delivery is not configured." };
    if (typeof to !== "string" || !addressPattern.test(to)) return { sent: false, reason: "Check the recipient address." };
    try {
        if (provider() === "gmail") {
            const result = await gmailTransport().sendMail({
                from: { name: "ProjectFlow", address: gmailUser() },
                to: [{ address: to, name: "" }], subject, text, html: renderMail(subject, text)
            });
            return { sent: result.accepted.length === 1 };
        }
        await axios.post("https://api.resend.com/emails", {
            from: process.env.MAIL_FROM.trim(), to: [to], subject, text, html: renderMail(subject, text)
        }, {
            headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY.trim() },
            timeout: 8000, maxRedirects: 0
        });
        return { sent: true };
    } catch (error) {
        // Provider errors can contain credentials, recipient addresses and reset links.
        console.warn(provider(), "delivery failed", error.responseCode || error.response?.status || "network error");
        const status = error.response?.status;
        let reason = "The mail service could not confirm delivery. Try again later.";
        if (provider() === "resend") {
            const message = String(error.response?.data?.message || "");
            if (/only send testing emails/i.test(message)) {
                reason = "Resend only allows test emails to your own account. Verify a sender domain and update MAIL_FROM to invite others.";
            } else if (status === 401) reason = "Check the Resend API key and its sending permissions.";
            else if (status === 403) reason = "Resend denied this request. Check sender domain verification and key permissions.";
            else if (status === 429) reason = "Resend reached a sending limit. Check the account quota before retrying.";
        }
        return { sent: false, reason };
    }
}

export async function reminders() {
    if (!mailReady()) return;
    const now = new Date();
    const tasks = await Task.find({
        assignedTo: { $ne: null }, status: { $ne: "COMPLETED" },
        dueDate: { $gte: now, $lte: new Date(+now + 86400000) },
        $expr: { $ne: [{ $ifNull: ["$remindedFor", null] }, "$dueDate"] }
    }).populate("assignedTo", "email emailVerified");
    for (const task of tasks) {
        const user = task.assignedTo;
        if (!user?.emailVerified || !await Member.exists({ project: task.project, user: user._id })) continue;
        if (await sendMail(user.email, "Task due soon", task.title + " is due within 24 hours. " + site() + "/tasks?projectId=" + task.project)) {
            await Task.updateOne({ _id: task._id, dueDate: task.dueDate }, { remindedFor: task.dueDate });
        }
    }
}
