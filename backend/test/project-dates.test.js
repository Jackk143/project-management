import test from "node:test";
import assert from "node:assert/strict";
import Project from "../src/models/project.models.js";
import Member from "../src/models/projectmember.models.js";
import { createProject, updateProject } from "../src/services/project.service.js";

const userId = "507f1f77bcf86cd799439011";

test("optional project dates survive serialization, partial updates and clearing", async t => {
    t.mock.method(Member, "create", async () => ({}));
    t.mock.method(Member, "findOne", async () => ({ role: "ADMIN" }));
    t.mock.method(Project, "create", async fields => new Project(fields));
    const empty = await createProject({ name: "No dates", userId });
    assert.equal(empty.startDate, null);
    const day = "2028-02-29";
    const project = await createProject({ name: "Workshop", userId, startDate: day, endDate: day });
    const stored = Project.hydrate(project.toObject());
    assert.equal(stored.startDate, day);
    assert.equal(stored.endDate, day);
    t.mock.method(Project, "findById", async () => stored);
    const save = t.mock.method(stored, "save", async () => stored);
    const update = fields => updateProject({ projectId: stored.id, userId, ...fields });
    await assert.rejects(update({ startDate: "2028-03-01" }), /before start/);
    assert.equal(save.mock.callCount(), 0);
    await update({ endDate: "2028-03-03" });
    assert.equal(stored.startDate, day);
    await update({ startDate: "" });
    assert.equal(stored.startDate, null);
    assert.equal(stored.endDate, "2028-03-03");
    await update({ endDate: null });
    assert.equal(stored.endDate, null);
});

test("reject impossible dates and reversed ranges before insertion", async () => {
    for (const startDate of ["2027-02-29", "2028-04-31", "01/02/2028", 42]) {
        await assert.rejects(createProject({ userId, startDate }), { statusCode: 400 });
    }
    await assert.rejects(createProject({ userId, startDate: "2028-05-02", endDate: "2028-05-01" }), /before start/);
});
