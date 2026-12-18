import test from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { sendMail, mailReady } from "../src/services/mail.js";

test("empty mail settings disable delivery without contacting Resend", async t => {
    process.env.RESEND_API_KEY = "";
    process.env.MAIL_FROM = "";
    const post = t.mock.method(axios, "post", async () => {});
    assert.equal(await sendMail("test@example.invalid", "Subject", "Body"), false);
    assert.equal(post.mock.callCount(), 0);
});

test("mail carries plain text and escaped HTML with a working reset link", async t => {
    process.env.RESEND_API_KEY = "test-only";
    process.env.MAIL_FROM = "ProjectFlow <test@example.invalid>";
    process.env.FRONTEND_URL = "https://example.invalid";
    assert.ok(mailReady());
    const post = t.mock.method(axios, "post", async () => ({}));
    const text = "<b>Hello</b> https://example.invalid/account/reset#sample";
    assert.ok(await sendMail("recipient@example.invalid", "Password reset", text));
    const [url, data] = post.mock.calls[0].arguments;
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(data.text, text);
    assert.ok(data.html.includes('href="https://example.invalid/account/reset#sample"'));
    assert.ok(data.html.includes("&lt;b&gt;Hello&lt;/b&gt;"));
});
