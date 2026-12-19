import { useEffect, useState } from "react";
import api from "../services/api.js";
import { useAuth } from "../context/useAuth.js";
import { Link } from "react-router-dom";
import Repository, { RepositoryPicker } from "./Repository.jsx";

function Panel({ children, title = "GitHub" }) {
    const [session, setSession] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(new URLSearchParams(location.search).has("github") ? "GitHub authorization did not finish." : "");
    async function run(action) {
        setBusy(true);
        setError("");
        try { await action(); }
        catch (err) { setError(err.response?.data?.message || "Could not reach GitHub. Please retry."); }
        finally { setBusy(false); }
    }
    useEffect(() => {
        api.get("/github/session").then(({ data }) => setSession(data))
            .catch(() => setError("Could not load GitHub connection."));
    }, []);
    async function connect() {
        const { data } = await api.post("/github/connect", { back: location.pathname });
        location.assign(data.url);
    }
    return <fieldset className="github-panel" disabled={busy}>
        <legend>{title}</legend>
        {error && <p role="alert">{error}</p>}
        {session && !session.enabled && <small>Ask your server administrator to configure the GitHub App.</small>}
        {session?.enabled && <div className="work-row">
            {session.login ? <><strong>@{session.login}</strong>
                <button type="button" onClick={() => run(async () => {
                    await api.delete("/github/session");
                    setSession({ enabled: true });
                })}>Disconnect account</button></> :
                <button type="button" onClick={() => run(connect)}>Connect GitHub</button>}
        </div>}
        {children(run, session?.login)}
    </fieldset>;
}

export function Repositories({ project, manage, role }) {
    const [repos, setRepos] = useState(project.repositories || []);
    const [name, setName] = useState("");
    const [picking, setPicking] = useState(false);
    const query = new URLSearchParams(location.search);
    const [selected, select] = useState(Number(query.get("repo")) || repos[0]?.id);
    const repoToShow = repos.find(repo => repo.id === selected);
    const pull = Number(query.get("pull"));
    const path = "/github/projects/" + project._id;
    const editable = manage && project.status === "ACTIVE";
    if (!editable && !repos.length) return null;
    return <Panel title="GitHub workspace">{(run, login) => <>
        {!login && repos.length > 0 && project.status === "ACTIVE" &&
            <small>Connect GitHub to browse files, branches, commits, pull requests, issues and Actions.</small>}
        {repos.map(repo => <div className="work-row" key={repo.id}>
            <a href={"https://github.com/" + repo.name} target="_blank" rel="noreferrer">{repo.name}</a>
            <small>{repo.base}</small>
            {login && project.status === "ACTIVE" && <button type="button"
                onClick={() => select(selected === repo.id ? null : repo.id)}>
                {selected === repo.id ? "Close workspace" : "Open workspace"}
            </button>}
            {editable && <button type="button" onClick={() => {
                if (confirm("Stop syncing this repository? GitHub branches and pull requests will be kept.")) {
                    run(async () => setRepos((await api.delete(path + "/" + repo.id)).data));
                }
            }}>Unlink</button>}
        </div>)}
        {login && repoToShow && project.status === "ACTIVE" && <Repository
            key={selected} project={project._id} repo={repoToShow} manage={editable}
            contribute={role !== "VIEWER"} login={login}
            initialPull={selected === Number(query.get("repo")) && Number.isSafeInteger(pull) && pull > 0 ? pull : null}/>}
        {editable && login && picking && <RepositoryPicker choose={value => { setName(value); setPicking(false); }}/>}
        {editable && login && <form className="work-row" onSubmit={e => {
            e.preventDefault();
            run(async () => {
                const linked = (await api.post(path, { name: name.trim() })).data;
                setRepos(linked);
                select(linked.find(item => item.name.toLowerCase() === name.trim().toLowerCase())?.id);
                setName("");
                setPicking(false);
            });
        }}>
            <button type="button" aria-expanded={picking} onClick={() => setPicking(!picking)}>{picking ? "Hide repositories" : "Browse repositories"}</button>
            <input aria-label="GitHub repository" name="repo" value={name} onChange={e => setName(e.target.value)} placeholder="owner/repository" required />
            <button>Link repository</button>
        </form>}
        {editable && <small>Link a repository you administer. Project members can see its name and task branch details. Grant code access on GitHub.</small>}
    </>}</Panel>;
}

function GitSteps({ repo, dev, run }) {
    const [existing, setExisting] = useState(false);
    const [copied, setCopied] = useState("");
    const clone = "git clone --branch " + dev.branch + " https://github.com/" + repo.name + ".git";
    const checkout = existing
        ? ["git fetch origin", "git switch " + dev.branch, "git pull --ff-only origin " + dev.branch]
        : [clone, "cd -- " + repo.name.split("/")[1]];
    const push = "git push -u origin " + dev.branch;
    function commands(lines, label) {
        const text = lines.join("\n");
        return <div className="git-command">
            <pre>{text}</pre>
            <button type="button" onClick={() => run(async () => {
                await navigator.clipboard.writeText(text);
                setCopied(text);
            })}>{copied === text ? "Copied" : label}</button>
        </div>;
    }
    return <div className="git-steps">
        <strong>1. Get the task branch</strong>
        <div className="work-row">
            <button type="button" aria-pressed={!existing} onClick={() => setExisting(false)}>First clone</button>
            <button type="button" aria-pressed={existing} onClick={() => setExisting(true)}>Already cloned</button>
        </div>
        <span>{existing
            ? "Open the cloned folder in VS Code. Check git status and git remote -v first. Save any pending work and confirm origin points to " + repo.name + ". Run each line separately and stop on errors."
            : "In VS Code, open Terminal > New Terminal in a parent folder where you want to download this repository."}</span>
        {commands(checkout, "Copy Git commands")}
        <strong>2. Edit and commit</strong>
        <span>Open the repository folder in VS Code. Check the branch in the bottom left. Edit and save your files. In Source Control, review changes, click + beside each file for this task, enter a message and click Commit.</span>
        <strong>3. Push your commits</strong>
        <span>Run this in the repository terminal. Sign in to GitHub if prompted.</span>
        {commands([push], "Copy push command")}
        <strong>4. Review and merge</strong>
        <span>{dev.pull && dev.phase !== "CLOSED"
            ? "Open the review link. Push further commits to this branch to update the same pull request."
            : "After the push succeeds, create a pull request here. Ask a teammate to review it on GitHub and merge into " + dev.base + "."}</span>
    </div>;
}

export function Development({ task, edit }) {
    const { user } = useAuth();
    const manager = ["OWNER", "ADMIN"].includes(task.projectRole);
    const canStart = edit && (manager || task.assignedTo?._id === user._id);
    const dev = task.development;
    const [id, setId] = useState(dev?.repo || task.repositories?.[0]?.id);
    const repo = task.repositories?.find(item => item.id === id);
    const path = "/github/projects/" + task.projectId + "/tasks/" + task._id + "/";
    async function detach() {
        if (!confirm("Return this task to manual tracking? The GitHub branch and pull requests will remain.")) return;
        const { data } = await api.delete(path + "branch");
        setId(task.repositories?.[0]?.id);
        window.dispatchEvent(new CustomEvent("development-updated", { detail: data }));
    }
    if (!repo && !dev) return null;
    const detachButton = run => manager && dev && <button type="button" onClick={() => run(detach)}>Stop tracking branch</button>;
    if (!repo) return <Panel>{run => <><small>Repository unlinked. Sync paused.</small>{detachButton(run)}</>}</Panel>;
    const url = "https://github.com/" + repo.name;
    async function start(action) {
        const { data } = await api.post(path + action, { repo: id });
        window.dispatchEvent(new CustomEvent("development-updated", { detail: data }));
    }
    return <Panel>{(run, login) => <>
        {!dev && <select aria-label="Task repository" value={id} onChange={e => setId(Number(e.target.value))}>
            {task.repositories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>}
        {dev?.ready ? <>
            <a href={url + "/tree/" + dev.branch} target="_blank" rel="noreferrer">{repo.name} / {dev.branch}</a>
            <small>Target branch: {dev.base}</small>
            {dev.phase === "MERGED" ? <strong>Merged into {dev.base}</strong> :
                <GitSteps repo={repo} dev={dev} run={run} />}
            <div className="work-row">
                <a href={url + "/commits/" + dev.branch} target="_blank" rel="noreferrer">View commits</a>
                {dev.pull && <Link to={"/projects/" + task.projectId + "?repo=" + id + "&pull=" + dev.pull}>Review in ProjectFlow</Link>}
                {dev.pull && <a href={url + "/pull/" + dev.pull} target="_blank" rel="noreferrer">Review #{dev.pull} · {dev.phase}</a>}
                {canStart && login && dev.phase !== "MERGED" &&
                    <button type="button" onClick={() => run(() => start("refresh"))}>Sync pull request</button>}
                {canStart && login && (!dev.pull || dev.phase === "CLOSED") &&
                    <button type="button" onClick={() => run(() => start("pull"))}>Create pull request</button>}
            </div>
        </> : canStart && login && task.status !== "COMPLETED" && <button type="button" onClick={() => run(() => start("branch"))}>
            {dev ? "Retry branch creation" : "Create task branch"}
        </button>}
        {detachButton(run)}
    </>}</Panel>;
}
