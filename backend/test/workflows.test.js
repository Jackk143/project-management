import test from "node:test";
import assert from "node:assert/strict";
import { GuestInvite, Invitation, Activity } from "../src/models/workspace.js";
import Project from "../src/models/project.models.js";
import File from "../src/models/projectfile.models.js";
import Member from "../src/models/projectmember.models.js";
import User from "../src/models/user.models.js";
import Task from "../src/models/task.models.js";
import { cloudinary } from "../src/utils/cloudinary.js";
import { deleteProject } from "../src/services/project.service.js";
import { addMember } from "../src/services/project-member.service.js";
import { getDashboard } from "../src/services/dashboard.service.js";
import { agentService } from "../src/services/agent.service.js";

const request = { projectId: "p", userId: "u" };

test("non-owner cannot start cleanup", async t => {
    t.mock.method(Member, "findOne", async () => ({ role: "ADMIN" }));
    await assert.rejects(deleteProject(request), /Only the project owner/);
});

for (const result of ["error", "ok", "not found"]) {
    test("project cleanup with storage result " + result, async t => {
        const calls = [];
        for (const model of [GuestInvite, Invitation, Activity]) t.mock.method(model, "deleteMany", async () => {});
        t.mock.method(Member, "findOne", async () => ({ role: "OWNER" }));
        t.mock.method(File, "find", async scope => {
            assert.deepEqual(scope, { project: "p" });
            return [{ _id: "f", storageKey: "key", url: "https://cdn/raw/upload/f" }];
        });
        t.mock.method(cloudinary.uploader, "destroy", async (key, options) => {
            assert.equal(key, "key");
            assert.equal(options.resource_type, "raw");
            return { result };
        });
        for (const [model, method] of [[File, "deleteOne"], [Task, "deleteMany"],
            [Member, "deleteMany"], [Project, "findByIdAndDelete"]]) {
            t.mock.method(model, method, async filter => calls.push(filter));
        }
        if (result === "error") {
            await assert.rejects(deleteProject(request), /cleanup failed/);
            assert.deepEqual(calls, []);
        } else {
            await deleteProject(request);
            assert.deepEqual(calls, [{ _id: "f" }, { project: "p" },
                { project: "p", role: { $ne: "OWNER" } }, "p", { project: "p" }]);
        }
    });
}

test("member lookup uses exact normalized email or username", async t => {
    t.mock.method(Project, "findById", async () => ({}));
    t.mock.method(Member, "findOne", async () => null);
    t.mock.method(Member, "create", async data => ({ populate: () => data }));
    const lookup = t.mock.method(User, "findOne", async () => ({ _id: "resolved" }));
    for (const identifier of [" A@Example.com ", "Alex"]) {
        const added = await addMember({ projectId: "p", identifier });
        assert.equal(added.user, "resolved");
    }
    assert.deepEqual(lookup.mock.calls.map(c => c.arguments[0]), [
        { email: "a@example.com" }, { username: "Alex" }
    ]);
    await assert.rejects(addMember({ projectId: "p", identifier: "Alex", role: "OWNER" }), /Invalid/);
});

test("dashboard scopes both queries to caller memberships", async t => {
    t.mock.method(Member, "find", filter => {
        assert.deepEqual(filter, { user: "u" });
        return { populate: async () => [{ project: { _id: "p" } }, { project: null }] };
    });
    const scope = { project: { $in: ["p"] } };
    t.mock.method(Member, "distinct", async (_, filter) => {
        assert.deepEqual(filter, scope);
        return ["u"];
    });
    t.mock.method(Task, "aggregate", async pipeline => {
        assert.deepEqual(pipeline[0].$match, scope);
        return [{ totals: [], upcoming: [] }];
    });
    const data = await getDashboard("u");
    assert.equal(data.count, 0);
    assert.equal(data.memberCount, 1);
});

test("unconfigured AI gives labeled read-only summary", async t => {
    const old = process.env.AI_SERVICE_URL;
    delete process.env.AI_CHAT_ENDPOINT;
    delete process.env.AI_SERVICE_URL;
    t.after(() => { if (old !== undefined) process.env.AI_SERVICE_URL = old; });
    t.mock.method(Task, "countDocuments", async query => query.status ? 1 : 3);
    t.mock.method(Task, "findOne", () => ({ sort: () => ({ select: async () => null }) }));
    const result = await agentService({ ...request, message: "summary" });
    assert.equal(result.mode, "local");
    assert.match(result.reply, /2 of 3/);
});

test("dashboard HTTP route requires login and returns scoped stats", async t => {
    const { default: app } = await import("../src/app.js");
    const { default: jwt } = await import("jsonwebtoken");
    const secret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "isolated-test-only";
    t.after(() => {
        if (secret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = secret;
    });
    t.mock.method(User, "findById", id => ({ select: async () => ({ _id: id }) }));
    t.mock.method(Member, "find", ({ user }) => {
        assert.equal(user, "u");
        return { populate: async () => [] };
    });
    t.mock.method(Member, "distinct", async () => []);
    t.mock.method(Task, "aggregate", async () => [{ totals: [], upcoming: [] }]);
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
    t.after(() => server.close());
    const url = "http://127.0.0.1:" + server.address().port + "/api/projects/dashboard";
    assert.equal((await fetch(url)).status, 401);
    const token = jwt.sign({ userId: "u" }, process.env.JWT_SECRET);
    const response = await fetch(url, { headers: { Cookie: "accessToken=" + token } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        projects: [], count: 0, completed: 0, memberCount: 0, upcoming: []
    });
});
