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
    return <details className="work-panel team-access">
        <summary>Team access{pending.length > 0 && " (" + pending.length + " pending)"}</summary>
        {manage && <>
            <p>{error || (pending.length ? "Pending invitations" : "No pending invitations")}</p>
            {pending.map(inv => <div className="work-row" key={inv._id}>
                {inv.email || "@" + inv.user?.username} - {inv.role}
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
    </details>;
}

export function Inbox() {
    const { user } = useAuth();
    const [offers, reloadOffers, offerError] = useWorkspace("task-invites", true);
    const [invites, refresh, error] = useWorkspace("invitations", true);
    const [feed, reload, issue] = useWorkspace("feed", true);
    const [only, filter] = useState(false);
    const unread = feed.filter(row => row.unread);
    return <div className="page-shell inbox-page">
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
                        reloadOffers(); refresh(); reload(); window.dispatchEvent(new Event("projects-changed"));
                    })}>{label}</button>)}</div>
            </article>)}
            {invites.map(i => <div className="work-row" key={i._id}>
                {i.project?.name} - {i.role}
                {["Accept","Decline"].map(label => <button key={label} onClick={() => run(async () => {
                    await api.post("/workspace/invitations/" + i._id + "/" + label.toLowerCase());
                    refresh(); reload(); window.dispatchEvent(new Event("projects-changed"));
                })}>{label}</button>)}
            </div>)}
        </section>
        <section className="work-panel">
            <div className="work-row"><h3>Recent activity - {unread.length} unread</h3>
                <label><input type="checkbox" checked={only} onChange={e => filter(e.target.checked)} /> Mentions</label>
                <button disabled={!unread.length} onClick={() => run(async () => {
                    await api.post("/workspace/read", { ids: unread.map(i => i._id) });
                    reload(); window.dispatchEvent(new Event("inbox-changed"));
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

export function InviteReceipt({ result, projectId, dismiss }) {
    const [copied, setCopied] = useState(false);
    if (!result || result.projectId !== projectId) return null;
    return <section className="work-panel invite-receipt" role="status">
        <strong>{result.link ? (result.sent ? "Invitation submitted for delivery" : "Invitation created. Email delivery failed.") : "Invitation available in the recipient's Inbox"}</strong>
        {result.link && <>
            {!result.sent && result.reason && <p role="alert">{result.reason}</p>}
            {["localhost", "127.0.0.1", "[::1]"].includes(new URL(result.link).hostname) &&
                <p role="alert">Local link only. Open it in a private window on this computer. To invite someone elsewhere, create a new link after deployment.</p>}
            <p>Share only with {result.email}. This link expires in seven days. Sending a replacement invalidates it.</p>
            <input aria-label="Invitation link" readOnly value={result.link} onFocus={e => e.target.select()} />
            <button onClick={async () => {
                try { await navigator.clipboard.writeText(result.link); setCopied(true); }
                catch { window.alert("Select the link and copy it manually."); }
            }}>{copied ? "Copied" : "Copy invitation link"}</button>
        </>}
        <button onClick={dismiss}>Dismiss</button>
    </section>;
}
