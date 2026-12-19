import axios from "axios";
import test from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import User from "../src/models/user.models.js";
import api from "../../frontend/src/services/api.js";

test("account lifecycle using the real HTTP routes with in-memory user storage", async t => {
    process.env.JWT_SECRET = "test-access";
    process.env.REFRESH_TOKEN_SECRET = "test-refresh";
    let account;
    const publicUser = () => {
        const { _id, name, username, email, sessionVersion } = account;
        return { _id, name, username, email, sessionVersion };
    };
    t.mock.method(User, "findOne", async () => account);
    t.mock.method(User, "create", async fields => {
        account = { ...fields, _id: "user1", sessionVersion: 0, save: async () => {} };
        return account;
    });
    t.mock.method(User, "findById", () => Object.assign(Promise.resolve(account), {
        select: async fields => fields === "+refreshToken" ? account : publicUser()
    }));
    function apply(update) {
        Object.assign(account, update.$set);
        account.sessionVersion += update.$inc?.sessionVersion || 0;
    }
    t.mock.method(User, "findByIdAndUpdate", (_, update) => {
        apply(update);
        return { select: async () => publicUser() };
    });
    t.mock.method(User, "updateOne", async (where, update) => {
        if (!Object.keys(where).every(key => account[key] === where[key])) return { matchedCount: 0 };
        apply(update);
        return { matchedCount: 1 };
    });
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
    t.after(() => server.close());
    async function request(path, status, body, cookie = "", method = "POST") {
        const result = await fetch("http://127.0.0.1:" + server.address().port + "/api/auth/" + path, {
            method, headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body)
        });
        const json = await result.json();
        assert.equal(result.status, status, path + " " + json.message);
        return { data: json.data, cookies: result.headers.getSetCookie().map(c => c.split(";")[0]).join("; ") };
    }
    const login = { email: "demo@example.org", password: "initialPassword" };
    const profile = { name: "Test User", username: "tester" };
    await request("register", 400, { ...login, ...profile, password: "short" });
    process.env.MAIL_PROVIDER = "resend";
    process.env.MAIL_FROM = "test@example.invalid";
    process.env.RESEND_API_KEY = "mock";
    let otp;
    t.mock.method(axios, "post", async (_, body) => { otp = body.text.match(/\d{6}/)[0]; });
    await request("register", 202, { ...login, ...profile });
    await request("register", 201, { ...login, ...profile, otp });
    const session = await request("login", 200, login);
    assert.equal(session.data.user._id, "user1");
    await request("me", 401, profile, "", "PATCH");
    const edited = await request("me", 200, { ...profile, name: "Edited", email: "ignored" }, session.cookies, "PATCH");
    assert.equal(edited.data.user.name, "Edited");
    assert.equal(account.email, login.email);
    const rotated = await request("refresh-token", 200, {}, session.cookies);
    await request("refresh-token", 401, {}, session.cookies);
    const newPassword = "changedPassword";
    await request("password", 400, { currentPassword: "wrong", newPassword }, rotated.cookies, "PATCH");
    await request("password", 200, { currentPassword: login.password, newPassword }, rotated.cookies, "PATCH");
    await request("me", 401, undefined, rotated.cookies, "GET");
    await request("refresh-token", 401, {}, rotated.cookies);
    await request("login", 401, login);
    const fresh = await request("login", 200, { ...login, password: newPassword });
    await request("logout", 200, {}, fresh.cookies);
    await request("me", 401, undefined, fresh.cookies, "GET");
});

test("concurrent expired requests share one renewal and login errors are never retried", async () => {
    let renewals = 0;
    api.defaults.adapter = async config => {
        if (config.url === "/auth/refresh-token") {
            renewals++;
            await new Promise(resolve => setTimeout(resolve, 10));
        } else if (!config.retried) {
            throw Object.assign(new Error("Unauthorized"), { config, response: { status: 401 } });
        }
        return { status: 200, config, data: "ok" };
    };
    await Promise.all([api.get("/auth/me"), api.get("/projects")]);
    await assert.rejects(api.post("/auth/login"), /Unauthorized/);
    assert.equal(renewals, 1);
});
