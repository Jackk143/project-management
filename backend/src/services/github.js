import { createCipheriv, createDecipheriv, randomBytes, createHash, timingSafeEqual, createHmac } from "node:crypto";

export const random = () => randomBytes(32).toString("base64url");
export const digest = value => createHash("sha256").update(value).digest();

export function fail(statusCode, message) {
    throw Object.assign(new Error(message), { statusCode });
}

export function localPolling() {
    const origin = (process.env.FRONTEND_URL || "http://localhost:5173").split(",")[0].trim();
    return process.env.NODE_ENV !== "production" && !process.env.GITHUB_WEBHOOK_SECRET &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(origin);
}

export function configured() {
    const env = process.env;
    return Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET &&
        env.GITHUB_COOKIE_KEY?.length >= 32 && (localPolling() || env.GITHUB_WEBHOOK_SECRET?.length >= 32));
}

export function seal(data, seconds) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", digest(process.env.GITHUB_COOKIE_KEY), iv);
    const json = JSON.stringify({ ...data, expires: Date.now() + seconds * 1000 });
    const encrypted = Buffer.concat([cipher.update(json), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function open(value, user) {
    if (!value || !configured()) return null;
    try {
        const bytes = Buffer.from(value, "base64url");
        const cipher = createDecipheriv("aes-256-gcm", digest(process.env.GITHUB_COOKIE_KEY), bytes.subarray(0,12));
        cipher.setAuthTag(bytes.subarray(12,28));
        const data = JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]));
        if (data.user === String(user._id) && data.version === (user.sessionVersion ?? 0) &&
            data.expires > Date.now()) return data;
    } catch { return null; }
    return null;
}

export async function github(token, path, body, method = body ? "POST" : "GET") {
    const url = token ? "https://api.github.com" + path : "https://github.com/login/oauth/access_token";
    const headers = { Accept: "application/json", "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch(url, {
        method, headers, redirect: "error",
        body: JSON.stringify(body), signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
        const messages = {
            401: "GitHub session expired. Disconnect and reconnect GitHub.",
            403: "Check your access and the installed GitHub App permissions for this repository.",
            404: "GitHub could not find this item. Check the repository installation and permissions.",
            409: "GitHub reported a conflict. Refresh and check the branch.",
            422: "GitHub rejected this change. Check the branch, commits and permissions.",
            429: "GitHub request limit reached. Try again later."
        };
        const error = new Error(messages[response.status] || "GitHub request failed. Try again.");
        error.statusCode = response.status === 401 ? 403 : response.status;
        throw error;
    }
    return response.status === 204 ? null : response.json();
}

export function validSignature(bytes, signature, secret) {
    if (!Buffer.isBuffer(bytes) || !secret || secret.length < 32 || !/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
    const expected = createHmac("sha256", secret).update(bytes).digest();
    return timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"));
}

export function pullChange(payload) {
    const pr = payload.pull_request;
    const repo = payload.repository?.id;
    if (!Number.isSafeInteger(repo) || pr?.head?.repo?.id !== repo || pr.base?.repo?.id !== repo ||
        !Number.isSafeInteger(pr.number) || !Number.isFinite(Date.parse(pr.updated_at))) return null;
    const phases = {
        opened: ["OPEN", "IN_REVIEW"], reopened: ["OPEN", "IN_REVIEW"],
        synchronize: ["OPEN", "IN_REVIEW"], ready_for_review: ["OPEN", "IN_REVIEW"],
        closed: pr.merged ? ["MERGED", "COMPLETED"] : ["CLOSED", "IN_PROGRESS"],
        submitted: pr.state !== "open" ? null : {
            approved: ["APPROVED", "IN_REVIEW"],
            changes_requested: ["CHANGES_REQUESTED", "IN_PROGRESS"]
        }[payload.review?.state]
    };
    const change = phases[payload.action];
    if (!Array.isArray(change)) return null;
    const [phase, status] = change;
    return { phase, status, repo, branch: pr.head.ref, base: pr.base.ref, pull: pr.number,
        eventAt: new Date(payload.review?.submitted_at || pr.updated_at) };
}
