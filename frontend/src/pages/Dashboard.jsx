import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ArrowRight, CalendarDays, ChartPie, CheckCheck, Circle, CircleCheck, Clock3, FolderKanban, ListChecks, Plus, Users, TriangleAlert } from "lucide-react";
import { useAuth } from "../context/useAuth.js";
import { ProjectIcon } from "../components/Sidebar.jsx";
import { updateTask } from "../services/task.service.js";
import api from "../services/api.js";

const stages = [
    ["TODO", "To do", "#b9c3dd"], ["IN_PROGRESS","In progress","#6458ed"],
    ["IN_REVIEW","In review","#f6ac55"], ["COMPLETED","Completed","#29b89a"]
];
const date = new Intl.DateTimeFormat("en", { month:"short", day:"numeric", timeZone:"UTC" });
const percent = (value,total) => total ? Math.round(value*100/total) : 0;
const taskPath = task => "/tasks?projectId=" + task.project + "&task=" + task._id;
function Breakdown({ tasks, filter, choose }) {
    const segments = [];
    let offset = 0;
    for (const [key,label,color] of stages) {
        const count = tasks.filter(t => t.status === key).length;
        const length = tasks.length ? count / tasks.length * 100 : 0;
        const start = offset;
        offset += length;
        segments.push({ key, label, color, count, length, start });
    }
    const selected = segments.find(s => s.key === filter);
    return <section className="dash-panel breakdown">
        <header><h2>Task breakdown</h2><ChartPie size={18}/></header>
        <div className="split-chart">
            <button className="donut" aria-label="Show all tasks" onClick={() => choose("All")}>
                <svg viewBox="0 0 120 120" aria-hidden="true">
                    <circle cx="60" cy="60" r="50" fill="none" stroke="#eef0f6" strokeWidth="15"/>
                    {segments.map(s => <circle key={s.key} cx="60" cy="60" r="50" fill="none"
                        stroke={s.color} strokeWidth={selected === s ? 18 : 15} pathLength="100"
                        strokeDasharray={Math.max(0,s.length - (s.length === 100 ? 0 : Math.min(s.length/3,0.7))) + " 100"}
                        strokeDashoffset={-s.start} opacity={selected && selected !== s ? .25 : 1} />)}
                </svg>
                <strong>{selected?.count ?? tasks.length}</strong><small>{selected?.label || "Total tasks"}</small>
            </button>
            <div>{segments.map(s => <button key={s.key} aria-pressed={selected === s} onClick={() => choose(selected === s ? "All" : s.key)}>
                <i style={{background:s.color}}/>{s.label}<b>{s.count}</b>
            </button>)}</div>
        </div>
    </section>;
}

export default function Dashboard() {
    const { user } = useAuth();
    const { feed } = useOutletContext();
    const [data, setData] = useState(null);
    const [filter, choose] = useState("All");
    const [pending, setPending] = useState("");
    const [error, setError] = useState("");
    const [tick, retry] = useState(0);
    const [workload, showWorkload] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        const options = {signal:controller.signal};
        Promise.all([api.get("/projects/dashboard",options), api.get("/workspace/overview",options)])
            .then(([summary, tasks]) => {
                setData({ ...summary.data, tasks:tasks.data });
                setError("");
            }).catch(() => { if (!controller.signal.aborted) setError("Could not load your workspace."); });
        return () => controller.abort();
    }, [tick]);
    const now = new Date();
    const today = now.toISOString().slice(0,10);
    const greeting = now.getHours() < 12 ? "morning" : now.getHours() < 18 ? "afternoon" : "evening";
    const { tasks=[], projects=[], memberCount=0 } = data || {};
    const membership = new Map(projects.map(p => [p.project._id, p]));
    const done = t => t.status === "COMPLETED";
    const overdue = t => !done(t) && t.dueDate && t.dueDate.slice(0,10) < today;
    const completed = tasks.filter(done).length;
    const outstanding = tasks.length - completed;
    const late = tasks.filter(overdue).length;
    const visible = tasks.filter(t => {
        if (filter === "All") return true;
        if (filter === "My tasks") return t.assignedTo?._id === user._id;
        if (filter === "Overdue") return overdue(t);
        return t.status === filter;
    }).sort((a,b) => Number(done(a))-Number(done(b)) || (a.dueDate || "z").localeCompare(b.dueDate || "z"));
    const counts = new Map();
    for (const t of tasks.filter(t => !done(t))) {
        const name = t.assignedTo?.username || "Unassigned";
        counts.set(name, (counts.get(name) || 0) + 1);
    }
    async function toggle(task) {
        setPending(task._id);
        try {
            const status = done(task) ? "TODO" : "COMPLETED";
            await updateTask(task._id, { status });
            setData(current => ({...current, tasks:current.tasks.map(t => t === task ? {...t,status} : t)}));
            setError("");
            window.dispatchEvent(new Event("inbox-changed"));
        } catch { setError("Could not update this task. Please try again."); }
        finally { setPending(""); }
    }

    const stats = [
        ["Projects",projects.length, FolderKanban,"/projects","blue"],
        ["Open tasks",outstanding, ListChecks,"/tasks?open=1","violet"],
        ["Completed",completed, CircleCheck,"/tasks?status=COMPLETED","mint"],
        ["Team members",memberCount, Users,"/members","orange"]
    ];
    return <div className="page-shell home">
        <div className="page-header">
            <div><h1>Good {greeting}, {user.name.split(" ")[0]}</h1>
                <p><CalendarDays size={15}/>{now.toLocaleDateString("en-US",{weekday:"long", month:"long", day:"numeric", year:"numeric"})}</p>
            </div>
            <Link className="primary-button" to="/projects?new=1"><Plus size={18}/>New project</Link>
        </div>
        {error && <div className="auth-error" role="alert">{error} <button onClick={() => retry(tick+1)}>Retry</button></div>}
        {!data && !error && <p className="ui-loading">Loading workspace...</p>}
        {data && <>
            <div className="dash-stats">
                {stats.map(([label,value,Icon,to,color]) => <Link to={to} key={label}>
                    <span className={"metric " + color}><Icon size={22}/></span>
                    <div>{label}<strong>{value}</strong></div>
                    <ArrowRight className="hover-arrow" size={15}/>
                </Link>)}
            </div>
            <div className="home-grid">
                <section className="dash-panel focus-list">
                    <header><h2>Task overview</h2><Link to="/tasks">View all <ArrowRight size={14}/></Link></header>
                    <div className="dash-tabs">
                        {["All","My tasks","Overdue"].map(f => <button key={f} aria-pressed={filter === f} onClick={() => choose(f)}>{f}{f==="Overdue" && <em>{late}</em>}</button>)}
                        {stages.filter(s => s[0] === filter).map(([key,label]) => <button key={key} aria-pressed="true" onClick={() => choose("All")}>{label} &times;</button>)}
                    </div>
                    {!visible.length && <div className="zero"><CheckCheck size={30}/><strong>{!projects.length ? "Start your first project" : filter === "Overdue" ? "All caught up" : "No tasks here yet"}</strong>
                        <Link to={projects.length ? "/tasks" : "/projects?new=1"}>{projects.length ? "Go to tasks" : "Create a project"} <ArrowRight size={15}/></Link></div>}
                    <div className="quick-list">{visible.map(task => {
                        const entry = membership.get(task.project);
                        const DoneIcon = done(task) ? CircleCheck : Circle;
                        return <div className={"quick-row" + (done(task) ? " is-done" : "")} key={task._id}>
                            <button disabled={!!pending || !entry || entry.role === "VIEWER" || !!task.development?.branch} onClick={() => toggle(task)}
                                aria-label={(done(task) ? "Reopen " : "Complete ") + task.title}><DoneIcon size={20}/></button>
                            <Link to={taskPath(task)}><strong>{task.title}</strong><small>{entry?.project.name}</small></Link>
                            <span className={overdue(task) ? "late" : ""}>{overdue(task) && <TriangleAlert size={13}/>}{task.dueDate ? date.format(new Date(task.dueDate)) : "No date"}</span>
                        </div>;
                    })}</div>
                </section>
                <Breakdown tasks={tasks} filter={filter} choose={choose}/>
                <section className="dash-panel">
                    <header><h2>Project progress</h2><Link to="/projects">All projects <ArrowRight size={14}/></Link></header>
                    {!projects.length && <p>Project progress will appear here.</p>}
                    {projects.slice(0,5).map(({project}) => {
                        const list = tasks.filter(t => t.project === project._id);
                        const value = percent(list.filter(done).length,list.length);
                        return <Link className="progress-link" key={project._id} to={"/projects/"+project._id}>
                            <ProjectIcon project={project}/><span>{project.name}</span>
                            <progress max="100" value={value}/><b>{value}%</b>
                        </Link>;
                    })}
                </section>
                <section className="dash-panel">
                    <header><h2>{workload ? "Team workload" : "Recent activity"}</h2>
                        <button onClick={() => showWorkload(!workload)}>{workload ? "Activity" : "Workload"}</button></header>
                    {workload ? <>
                        {!counts.size && <p>No open tasks.</p>}
                        {[...counts].map(([name,n]) => <div key={name} className="progress-link"><span>{name}</span><progress value={n} max={outstanding}/><b>{n}</b></div>)}
                    </> : <>
                        {!feed.length && <p>Activity appears here as your team works.</p>}
                        {feed.slice(0,4).map(item => <Link className="event-line" key={item._id} to="/inbox">
                            <Clock3 size={16}/><span><strong>{item.actor?.name}</strong> &middot; {item.text}</span></Link>)}
                    </>}
                </section>
            </div>
        </>}
    </div>;
}
