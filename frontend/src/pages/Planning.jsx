import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarDays, ChartGantt, Clock, Flag, ListOrdered, RefreshCw, Repeat, Timer } from "lucide-react";
import api from "../services/api.js";
import { useAuth } from "../context/useAuth.js";
import { getUserProjects } from "../services/project.service.js";
import "./Planning.css";

const iso = date => date.toISOString().slice(0,10);
const due = task => task.dueDate?.slice(0,10);
const done = task => task.status === "COMPLETED";
const minutes = task => task.timeLogs.reduce((sum, log) => sum + log.minutes, 0);
const duration = total => Math.floor(total/60) + "h " + total%60 + "m";
const tabs = [["Backlog",ListOrdered],["Sprints",Timer],["Milestones",Flag],["Calendar",CalendarDays],["Gantt",ChartGantt],["Time",Clock]];
const day = 86400000;
const today = () => iso(new Date());

function Schedule({ tasks, milestones, pick, gantt }) {
    const [month, setMonth] = useState(today().slice(0,7));
    const first = new Date(month + "-01");
    const next = new Date(first);
    next.setUTCMonth(next.getUTCMonth()+1);
    const days = Array.from({ length: (next-first)/day }, (_,i) => iso(new Date(+first + day*i)));
    const items = [...tasks.filter(due).map(task => ({ ...task, end: due(task) })),
        ...milestones.map(m => ({ _id:m._id, end:m.end, title:m.name, marker:true }))];
    const visible = items.filter(item => item.end >= days[0] && (item.start || item.end) <= days.at(-1));
    function move(offset) {
        const date = new Date(first);
        date.setUTCMonth(date.getUTCMonth()+offset);
        setMonth(iso(date).slice(0,7));
    }
    return <>
        <div className="plan-line">
            <button onClick={() => move(-1)}>Previous</button>
            <strong>{first.toLocaleString("en", { month:"long", year:"numeric", timeZone:"UTC" })}</strong>
            <button onClick={() => move(1)}>Next</button>
            <button onClick={() => setMonth(today().slice(0,7))}>Today</button>
        </div>
        <div className="plan-scroll">
            {gantt ? <div className="plan-timeline" style={{ "--days":days.length }}>
                <div><b>Task / milestone</b>{days.map(d => <small key={d}>{Number(d.slice(-2))}</small>)}</div>
                {visible.map(item => {
                    const start = Math.max(0,(Date.parse(item.start || item.end)-first)/day);
                    const end = Math.min(days.length,(Date.parse(item.end)-first)/day+1);
                    return <div key={item._id}>
                        <span>{item.title}</span>
                        <button className={item.marker ? "marker" : done(item) ? "finished" : ""}
                            style={{ gridColumn:(start+2)+" / "+(end+2) }} title={item.title+" · "+(item.start || item.end)+" to "+item.end}
                            onClick={() => pick(item)}>{item.marker ? "◆" : item.title}</button>
                    </div>;
                })}
            </div> : <div className="plan-month">
                {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(label => <strong key={label}>{label}</strong>)}
                {days.map((date,i) => <div key={date} className={date === today() ? "current" : ""}
                    style={i ? {} : { gridColumnStart:(first.getUTCDay()+6)%7+1 }}>
                    {i+1}
                    {visible.filter(item => item.end === date).map(item => <button key={item._id}
                        className={item.marker ? "marker" : done(item) ? "finished" : ""} onClick={() => pick(item)}>
                        {item.marker && "◆ "}{item.title}</button>)}
                </div>)}
            </div>}
        </div>
        {!visible.length && <p>No scheduled work this month.</p>}
        <small>{tasks.filter(t => !due(t)).length} tasks without deadlines · Select a task to adjust dates.</small>
    </>;
}

function PlanEditor({ item, kind, save, cancel }) {
    return <form className="plan-line" onSubmit={event => {
        event.preventDefault();
        save({ kind, id:item._id, action:"save", ...Object.fromEntries(new FormData(event.target)) });
    }}>
        <label>Name<input required maxLength={100} name="name" defaultValue={item.name}/></label>
        {kind === "sprints" && <label>Start<input type="date" required name="start" defaultValue={item.start}/></label>}
        <label>End date<input type="date" required name="end" defaultValue={item.end}/></label>
        <button className="primary">Save</button><button type="button" onClick={cancel}>Cancel</button>
    </form>;
}

function TaskPanel({ project, tasks, task, manage, edit, save, close, user }) {
    const closed = project.sprints.find(s => s._id === task.sprint)?.state === "closed";
    return <section className="plan-panel">
        <div className="plan-line"><h2>{task.title}</h2>
            <Link to={"/tasks?projectId="+project._id+"&task="+task._id}>Open task</Link>
            <button onClick={close}>Close</button>
        </div>
        {manage && !closed && <form onSubmit={event => {
            event.preventDefault();
            const data = new FormData(event.target);
            save({ ...Object.fromEntries(data), dependencies:data.getAll("dependencies"), kind:"task",
                rank:Number(data.get("rank")), id:task._id, version:task.__v });
        }}>
            <div className="plan-line">
                <label>Sprint<select name="sprint" defaultValue={task.sprint || ""}><option value="">Backlog</option>
                    {project.sprints.filter(s => s.state !== "closed").map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select></label>
                <label>Milestone<select name="milestone" defaultValue={task.milestone || ""}><option value="">None</option>
                    {project.milestones.map(m => <option key={m._id} value={m._id}>{m.name}</option>)}
                </select></label>
                <label>Rank (lowest first)<input type="number" required name="rank" min="0" max="999999" defaultValue={task.rank ?? 100}/></label>
                <label>Start date<input type="date" name="start" defaultValue={task.start}/></label>
                <label>Deadline<input type="date" name="due" defaultValue={due(task)}/></label>
                <label>Repeat<select name="repeat" disabled={!!task.nextTask} defaultValue={task.repeat || ""}>
                    <option value="">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
                </select></label>
            </div>
            {tasks.length > 1 && <details><summary>Depends on ({task.dependencies.length})</summary>
                {tasks.filter(row => row !== task).map(row => <label className="dependency" key={row._id}>
                    <input type="checkbox" name="dependencies" defaultChecked={task.dependencies.includes(row._id)} value={row._id}/>{row.title}
                </label>)}
            </details>}
            <button className="primary">Save plan</button>
        </form>}
        {task.nextTask && <Link to={"/tasks?projectId="+project._id+"&task="+task.nextTask}>Next occurrence</Link>}
        <h3>Time logged · {duration(minutes(task))}</h3>
        {edit && <form className="plan-line" onSubmit={event => {
            event.preventDefault();
            const fields = Object.fromEntries(new FormData(event.target));
            save({ ...fields, minutes:Number(fields.minutes), id:task._id }, true);
        }}>
            <label>Date<input name="day" type="date" required defaultValue={today()}/></label>
            <label>Minutes<input name="minutes" type="number" required min="1" max="1440"/></label>
            <label>Work note<input name="note" maxLength={300}/></label>
            <button className="primary">Log time</button>
        </form>}
        {task.timeLogs.map(log => <div className="plan-line" key={log._id}>
            <span>{log.date} · {log.user?.name} · {duration(log.minutes)} {log.note}</span>
            {edit && log.user?._id === user._id && <button onClick={() => save({ id:task._id, remove:log._id },true)}>Remove</button>}
        </div>)}
    </section>;
}

function Planner({ id }) {
    const { user } = useAuth();
    const [data, setData] = useState(null);
    const [tab, setTab] = useState("Backlog");
    const [selected, select] = useState("");
    const [editing, setEditing] = useState(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [revision, refresh] = useState(0);
    const path = "/projects/"+id+"/planning";
    useEffect(() => {
        const controller = new AbortController();
        api.get(path,{ signal:controller.signal }).then(response => {
            setData(response.data);
            setError("");
        }).catch(() => {
            if (!controller.signal.aborted) setError("Unable to load this project.");
        });
        return () => controller.abort();
    }, [path,revision]);
    const reload = <button aria-label="Refresh planner" onClick={() => refresh(n => n+1)}><RefreshCw size={16}/></button>;
    if (!data) return <p>{error || "Loading plan..."} {reload}</p>;
    const { project, tasks, role } = data;
    const edit = role !== "VIEWER" && project.status === "ACTIVE";
    const manage = edit && role !== "MEMBER";
    const kind = tab.toLowerCase();
    const task = tasks.find(t => t._id === selected);
    const backlog = tasks.filter(t => !t.sprint && !done(t)).sort((a,b) => (a.rank ?? 100)-(b.rank ?? 100));
    const index = new Map(tasks.map(t => [t._id,t]));
    const blockers = row => row.dependencies.map(key => index.get(key)).filter(t => t && !done(t));
    function change(name) {
        setTab(name);
        select("");
        setEditing(null);
        setError("");
    }
    async function save(body, time = false) {
        setBusy(true);
        setError("");
        try {
            await api.post(path+(time ? "/time" : ""), { ...body, revision:project.planRevision });
            setEditing(null);
            select("");
            refresh(n => n+1);
        } catch (err) { setError(err.response?.data?.message || "Unable to save changes."); }
        finally { setBusy(false); }
    }
    function row(t) {
        const blocked = blockers(t);
        return <button className="plan-row" key={t._id} onClick={() => select(t._id)}>
            <strong>{t.repeat && <Repeat size={14}/>} {t.title}</strong>
            <span>{t.assignedTo?.name || "Unassigned"}</span>
            <span>{due(t) || "No deadline"}</span>
            <span>{tab === "Time" ? duration(minutes(t)) : t.status.replaceAll("_"," ")}</span>
            {!done(t) && blocked.length > 0 && <small>Blocked by {blocked.map(item => item.title).join(", ")}</small>}
        </button>;
    }
    return <fieldset className="planner" disabled={busy}>
        <nav className="plan-line">{tabs.map(([name,Icon]) => <button key={name} aria-pressed={tab === name} onClick={() => change(name)}>
            <Icon size={16}/>{name}</button>)}{reload}</nav>
        {error && <p role="alert">{error}</p>}
        {task ? <TaskPanel {...{ project, tasks, task, manage, edit, user, save }} close={() => select("")}/> :
        <section className="plan-panel">
            <div className="plan-line">
                <h2>{tab}</h2>
                {edit && <Link to={"/tasks?projectId="+id}>Manage tasks</Link>}
                {manage && ["Sprints","Milestones"].includes(tab) && !editing &&
                    <button className="primary" onClick={() => setEditing({})}>{tab === "Sprints" ? "New sprint" : "New milestone"}</button>}
            </div>
            {tab === "Backlog" && <>
                <small>{backlog.length} open tasks outside sprints · {tasks.filter(t => !done(t) && blockers(t).length).length} blocked across the project</small>
                {backlog.map(row)}
                {!backlog.length && <p>No open tasks in the backlog.</p>}
                <details><summary>All project tasks ({tasks.length})</summary>{tasks.map(row)}</details>
            </>}
            {tab === "Time" && <>
                <strong>{duration(tasks.reduce((sum,t) => sum+minutes(t),0))} logged across the project</strong>
                {tasks.map(row)}
            </>}
            {editing && <PlanEditor key={editing._id || "new"} item={editing} kind={kind} save={save} cancel={() => setEditing(null)}/>}
            {["Sprints","Milestones"].includes(tab) && !project[kind].length && !editing && <p>No {kind} yet.</p>}
            {["Sprints","Milestones"].includes(tab) && project[kind].map(item => {
                const related = tasks.filter(t => t[kind.slice(0,-1)] === item._id);
                const completed = related.filter(done).length;
                function action(name) {
                    if (name === "close" && !confirm("Close this sprint and return unfinished tasks to the backlog?")) return;
                    if (name === "remove" && !confirm("Remove this item?")) return;
                    save({ kind, id:item._id, action:name });
                }
                return <article key={item._id}>
                    <div className="plan-line"><h3>{item.name}</h3>
                        <span>{item.start && item.start+" to "}{item.end} · {item.state || (item.reached ? "Reached" : "Open")}</span>
                        {manage && <>
                            {item.state !== "closed" && <button onClick={() => setEditing(item)}>Edit</button>}
                            {item.state === "planned" && <button onClick={() => action("start")}>Start sprint</button>}
                            {item.state === "active" && <button onClick={() => action("close")}>Close sprint</button>}
                            {!item.state && <button onClick={() => action("toggle")}>{item.reached ? "Reopen" : "Mark reached"}</button>}
                            {!related.length && <button onClick={() => action("remove")}>Remove</button>}
                        </>}
                    </div>
                    <progress max={related.length || 1} value={completed}/> {completed}/{related.length} completed
                    {related.map(row)}
                    {!related.length && <p>Choose a task in Backlog to add it here.</p>}
                </article>;
            })}
            {["Calendar","Gantt"].includes(tab) && <Schedule tasks={tasks} milestones={project.milestones}
                pick={item => item.marker ? change("Milestones") : select(item._id)} gantt={tab === "Gantt"}/>}
        </section>}
    </fieldset>;
}

export default function Planning() {
    const [params, setParams] = useSearchParams();
    const [projects, setProjects] = useState(null);
    const [error, setError] = useState("");
    useEffect(() => {
        getUserProjects().then(result => setProjects(result.data.map(item => item.project)))
            .catch(() => setError("Unable to load projects."));
    }, []);
    const id = projects?.find(p => p._id === params.get("projectId"))?._id || projects?.[0]?._id;
    return <div className="page-shell">
        <div className="page-header">
            <h1>Planning</h1>
            {id && <select className="plan-select" aria-label="Planning project" value={id}
                onChange={e => setParams({ projectId:e.target.value })}>
                {projects.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>}
        </div>
        {error || (id ? <Planner key={id} id={id}/> : projects ? <Link to="/projects">Create or join a project</Link> : "Loading projects...")}
    </div>;
}
