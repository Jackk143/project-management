import { useEffect, useState } from "react";
import { useWorkspace, run } from "../services/workspace.js";
import api from "../services/api.js";
import { updateTask } from "../services/task.service.js";
import { Development } from "./GitHub.jsx";

function Attachments({ task }) {
    const [files, setFiles] = useState([]);
    const [error, setError] = useState("");
    const url = "/projects/" + task.projectId + "/files";
    useEffect(() => {
        api.get(url).then(({ data }) => setFiles(data.data)).catch(() => setError("Could not load files."));
    }, [url]);
    return <>
        <strong>Attachments</strong>{error}
        {files.filter(file => file.task === task._id).map(file =>
            <a key={file.id} href={file.url} target="_blank" rel="noreferrer">{file.originalName}</a>)}
        {["OWNER","ADMIN"].includes(task.projectRole) && <form onSubmit={e => {
            e.preventDefault();
            const form = e.currentTarget;
            const fields = new FormData(form);
            fields.append("taskId", task._id);
            run(async () => {
                const { data } = await api.post(url, fields);
                setFiles(current => [...current, data.data]);
                form.reset();
            });
        }}>
            <input type="file" required name="file" aria-label="Task attachment" />
            <button>Attach to task</button>
        </form>}
    </>;
}

function Discussion({ task, edit, items, setItems }) {
    const [comments, reload, error] = useWorkspace("feed?comments=1&task=" + task._id, true);
    const [busy, setBusy] = useState(false);
    const save = next => run(async () => {
        setBusy(true);
        try {
            await updateTask(task._id, { checklist: next });
            setItems(next);
        } finally { setBusy(false); }
    });
    return <div className="work-panel">
        <Development task={task} edit={edit} />
        <strong>Checklist</strong>
        {items.map((item, index) => <div key={index} className="work-row">
            <label><input type="checkbox" checked={!!item.done} disabled={!edit || busy}
                onChange={() => save(items.map((entry,i) => i === index ? { ...entry, done: !entry.done } : entry))} />
                {item.label}</label>
            {edit && <button disabled={busy} onClick={() => save(items.filter((_,i) => i !== index))}>Remove</button>}
        </div>)}
        {edit && <form onSubmit={e => {
            e.preventDefault();
            const field = e.currentTarget.elements.label;
            if (field.value.trim()) save([...items, { label: field.value.trim(), done: false }]);
            field.value = "";
        }}>
            <input aria-label="Subtask" name="label" placeholder="New subtask" maxLength={200} required />
            <button disabled={busy}>Add</button>
        </form>}
        <Attachments task={task} />
        <strong>Comments</strong>{error}
        {comments.map(row => <article key={row._id}><small>@{row.actor?.username} - {new Date(row.createdAt).toLocaleString()}</small><p>{row.text}</p></article>)}
        {edit && <form onSubmit={e => {
            e.preventDefault();
            const field = e.currentTarget.elements.message;
            run(async () => {
                await api.post("/workspace/tasks/" + task._id + "/comments", { text: field.value });
                field.value = "";
                reload();
            });
        }}>
            <textarea name="message" aria-label="Comment" placeholder="Comment or @mention" maxLength={2000} required />
            <button>Post comment</button>
        </form>}
    </div>;
}

export function Details({ task, edit }) {
    const [items, setItems] = useState(task.checklist || []);
    const [open, setOpen] = useState(false);
    return <details onToggle={e => setOpen(e.currentTarget.open)}>
        <summary>Checklist &amp; comments{task.repositories?.length ? " / GitHub" : ""}</summary>
        {open && <Discussion task={task} edit={edit} items={items} setItems={setItems} />}
    </details>;
}

export function Board({ tasks, statuses, move, permission, saving }) {
    const [target, setTarget] = useState(null);
    return <div className="work-board" onDragEnd={() => setTarget(null)}>{statuses.map(status => {
        const rows = tasks.filter(t => t.status === status);
        return <section key={status} className={target === status ? "drop-zone" : ""}
            onDragOver={e => { e.preventDefault(); setTarget(status); }}
            onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setTarget(null); }}
            onDrop={e => {
            setTarget(null);
            e.preventDefault();
            const task = tasks.find(t => t._id === e.dataTransfer.getData("text/plain"));
            if (task && task.status !== status && permission(task.projectId).canEdit) move(task._id, status);
        }}>
            <h3>{status.replaceAll("_", " ")} ({rows.length})</h3>
            {rows.map(task => {
                const edit = permission(task.projectId).canEdit;
                return <article className="work-panel" key={task._id} draggable={edit && !saving}
                    onDragStart={e => e.dataTransfer.setData("text/plain", task._id)}>
                    <div className="board-meta"><small>{task.projectName}</small><b data-state={task.priority}>{task.priority}</b></div>
                    <strong>{task.title}</strong>
                    <small>{task.assignedTo?.name || (task.inviteEmail ? "Invite pending" : "Unassigned")} / {task.dueDate?.slice(0,10) || "No deadline"}</small>
                    {edit && <select disabled={!!saving} value={status} aria-label={"Move " + task.title}
                        onChange={e => move(task._id, e.target.value)}>
                        {statuses.map(s => <option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}
                    </select>}
                    <Details task={task} edit={edit} />
                </article>;
            })}
        </section>;
    })}</div>;
}
