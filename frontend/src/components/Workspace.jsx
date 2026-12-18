import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api.js";
import { useAuth } from "../context/useAuth.js";

import { useWorkspace, run } from "../services/workspace.js";

export function TeamTools({ id, role, members }) {
    const manage = ["OWNER", "ADMIN"].includes(role);
    const [pending, reload, error] = useWorkspace(manage ? id + "/pending" : "");
    const change = (url, question) => run(async () => {
        if (!window.confirm(question)) return;
        await api.post("/workspace/" + id + "/" + url);
        window.location.assign("/projects");
    });
    return <section className="work-panel">
        <h3>Team access</h3>
        {manage && <>
            <p>{error || (pending.length ? "Pending invitations" : "No pending invitations")}</p>
            {pending.map(inv => <div className="work-row" key={inv._id}>
                @{inv.user?.username} - {inv.role}
                <button onClick={() => run(async () => {
                    await api.delete("/workspace/" + id + "/pending/" + inv._id);
                    reload();
                })}>Cancel invitation</button>
            </div>)}
        </>}
        {role === "OWNER" ? <form className="work-row" onSubmit={e => {
            e.preventDefault();
            change("transfer/" + e.currentTarget.elements.targetId.value,
                "Transfer ownership to the selected member? You will become an admin.");
        }}>
            <select name="targetId" required aria-label="New owner" defaultValue="">
                <option value="">Choose a new owner</option>
                {members.filter(m => m.user && m.role !== "OWNER").map(m =>
                    <option key={m._id} value={m.user._id}>@{m.user.username}</option>)}
            </select>
            <button>Transfer ownership</button>
        </form> : <button onClick={() => change("leave", "Leave this project and release your tasks?")}>Leave project</button>}
    </section>;
}

export function Inbox() {
    const { user } = useAuth();
    const [offers, reloadOffers, offerError] = useWorkspace("task-invites", true);
    const [invites, refresh, error] = useWorkspace("invitations", true);
    const [feed, reload, issue] = useWorkspace("feed", true);
    const [only, filter] = useState(false);
    const unread = feed.filter(row => row.unread);
    return <div className="page-shell">
        <h1>Inbox</h1>
        <section className="work-panel"><h3>Invitations</h3>
            {!user.emailVerified && <Link to="/settings">Verify your email in Settings to see task invitations.</Link>}
            {offerError || error || (!invites.length && !offers.length && "No pending invitations")}
            {offers.map(t => <article key={t._id}>
                <strong>{t.title}</strong>
                <p>Join {t.project?.name} as a member and take this task. Expires {new Date(t.inviteUntil).toLocaleDateString()}.</p>
                <div className="work-row">{["Accept","Decline"].map(label =>
                    <button key={label} onClick={() => run(async () => {
                        await api.post("/workspace/task-invites/" + t._id + "/" + label.toLowerCase());
                        reloadOffers(); refresh(); reload();
                    })}>{label}</button>)}</div>
            </article>)}
            {invites.map(i => <div className="work-row" key={i._id}>
                {i.project?.name} - {i.role}
                {["Accept","Decline"].map(label => <button key={label} onClick={() => run(async () => {
                    await api.post("/workspace/invitations/" + i._id + "/" + label.toLowerCase());
                    refresh(); reload();
                })}>{label}</button>)}
            </div>)}
        </section>
        <section className="work-panel">
            <div className="work-row"><h3>Recent activity - {unread.length} unread</h3>
                <label><input type="checkbox" checked={only} onChange={e => filter(e.target.checked)} /> Mentions</label>
                <button disabled={!unread.length} onClick={() => run(async () => {
                    await api.post("/workspace/read", { ids: unread.map(i => i._id) });
                    reload();
                })}>Mark all read</button>
            </div>
            {issue || (!feed.length && "No recent activity")}
            {feed.filter(i => !only || i.mentions.includes(user.username)).map(i =>
                <article key={i._id}>
                    <Link to={i.task ? "/tasks?projectId=" + i.project?._id : "/projects/" + i.project?._id}>{i.project?.name}</Link>
                    <small> - {new Date(i.createdAt).toLocaleString()} {i.unread && " - Unread"}</small>
                    <p><strong>{i.actor?.name}</strong> - {i.text}</p>
                </article>)}
        </section>
    </div>;
}

export function Insights() {
    const [tasks,, error] = useWorkspace("overview");
    const { user } = useAuth();
    const open = tasks.filter(t => t.status !== "COMPLETED");
    const today = new Date().toISOString().slice(0,10);
    const mine = open.filter(t => t.assignedTo?._id === user._id);
    const counts = new Map();
    for (const task of open) {
        const label = task.assignedTo?.username || "Unassigned";
        counts.set(label, (counts.get(label) || 0) + 1);
    }
    return <section className="work-panel">
        <h3>Workload - {open.filter(t => t.dueDate && t.dueDate.slice(0,10) < today).length} overdue</h3>
        {error || (!open.length && "No open tasks")}
        {[...counts].map(([label, count]) => <div className="work-row" key={label}>
            <span>{label}</span><progress value={count} max={open.length} /> {count} open
        </div>)}
        <h3>My open tasks - {mine.length}</h3>
        {mine.map(t => <Link key={t._id} to={"/tasks?projectId=" + t.project}>{t.title} - {t.dueDate?.slice(0,10) || "No deadline"}</Link>)}
    </section>;
}
