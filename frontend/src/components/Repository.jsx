import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CircleDot, FileText, Folder, GitBranch, GitCommitHorizontal, GitPullRequest, PlayCircle, RefreshCw } from "lucide-react";
import api from "../services/api.js";
import "./Repository.css";

const sections = [
    ["files", "Files", Folder], ["branches", "Branches", GitBranch],
    ["commits", "Commits", GitCommitHorizontal], ["pulls", "Pull requests", GitPullRequest],
    ["issues", "Issues", CircleDot], ["runs", "Actions", PlayCircle]
];

function Status({ value }) {
    return <span className="repo-status" data-state={value}>{value.replaceAll("_", " ")}</span>;
}

function External({ href, children }) {
    return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
}

function useRepository(url, version) {
    const [result, setResult] = useState({});
    useEffect(() => {
        if (!url) return;
        const controller = new AbortController();
        api.get(url, { signal: controller.signal }).then(({ data }) => {
            if (!controller.signal.aborted) setResult({ url, version, data });
        }).catch(error => {
            if (controller.signal.aborted) return;
            setResult({ url, version, error: error.response?.data?.message || "Could not load GitHub. Try refreshing." });
        });
        return () => controller.abort();
    }, [url, version]);
    return result.url === url && result.version === version ? result : {};
}

export function RepositoryPicker({ choose }) {
    const [installationPage, setInstallationPage] = useState(1);
    const [id, setId] = useState(null);
    const [page, setPage] = useState(1);
    const [version, setVersion] = useState(0);
    const installs = useRepository("/github/installations?page=" + installationPage, version);
    const items = installs.data?.items || [];
    const current = items.find(item => item.id === id) || items[0];
    const list = useRepository(current ? "/github/installations/" + current.id + "?page=" + page : "", version);
    function changeInstallationPage(value) {
        setInstallationPage(value);
        setPage(1);
        setId(null);
    }
    return <div className="repo-browser">
        <div className="repo-line">
            {current && <select value={current.id} aria-label="GitHub installation" onChange={e => {
                setId(Number(e.target.value));
                setPage(1);
            }}>{items.map(item => <option key={item.id} value={item.id}>{item.account}</option>)}</select>}
            {installationPage > 1 && <button type="button" onClick={() => changeInstallationPage(installationPage - 1)}>Previous accounts</button>}
            {installs.data?.more && <button type="button" onClick={() => changeInstallationPage(installationPage + 1)}>More accounts</button>}
            <button type="button" onClick={() => setVersion(version + 1)}>Refresh access</button>
            <External href="https://github.com/settings/installations">Manage GitHub access</External>
        </div>
        {current && <small>Issues: {current.issues || "no access"} · Actions: {current.actions || "no access"}</small>}
        {(installs.error || list.error) && <p role="alert">{installs.error || list.error}</p>}
        {!installs.error && !list.error && (!installs.data || (current && !list.data)) && <small>Loading repositories...</small>}
        {(installs.data?.items.length === 0 || list.data?.items.length === 0) && <small>Grant the GitHub App access to a repository, then refresh.</small>}
        <div className="repo-line">
            {list.data?.items.map(row => <button key={row.id} type="button" disabled={row.archived}
                onClick={() => choose(row.name)}>{row.name}{row.private && " (private)"}{row.archived && " (archived)"}</button>)}
        </div>
        <div className="repo-line">
            {page > 1 && <button type="button" onClick={() => setPage(page - 1)}>Previous repositories</button>}
            {list.data?.more && <button type="button" onClick={() => setPage(page + 1)}>More repositories</button>}
        </div>
    </div>;
}

function Files({ data, path, navigate, web, branch }) {
    const parts = path ? path.split("/") : [];
    return <>
        <div className="repo-line">
            <button type="button" onClick={() => navigate("")}>Root</button>
            {parts.map((part, index) => <button type="button" key={index}
                onClick={() => navigate(parts.slice(0, index + 1).join("/"))}>/ {part}</button>)}
        </div>
        {data.files ? <>
            {!data.files.length && <p>This directory is empty.</p>}
            {data.files.map(file => {
                const Icon = file.type === "dir" ? Folder : FileText;
                return <div className="repo-item" key={file.path}>
                    <button type="button" onClick={() => navigate(file.path)}><Icon size={16}/>{file.name}</button>
                    <small>{file.type === "dir" ? "Folder" : file.size.toLocaleString() + " B"}</small>
                </div>;
            })}
            {data.truncated && <p>GitHub lists up to 1,000 entries per directory.</p>}
        </> : <>
            <External href={web + "/blob/" + encodeURIComponent(branch) + "/" + parts.map(encodeURIComponent).join("/")}>Open file on GitHub</External>
            {data.text == null ? <p>Open this binary or large file on GitHub.</p> : <pre>{data.text || "Empty file"}</pre>}
        </>}
    </>;
}

function Review({ pr, path, web, manage, contribute, post, login, close }) {
    const builds = useRepository(pr.sha.length === 40 ? path + "/runs?sha=" + pr.sha : "", 0);
    const [event, setEvent] = useState("COMMENT");
    const [body, setBody] = useState("");
    const own = pr.author === login;
    const open = pr.state === "open";
    const conflict = pr.mergeable === false;
    const target = path + "/pulls/" + pr.number;
    return <>
        <div className="repo-line">
            <button type="button" onClick={close}>Back to pull requests</button>
            <External href={web + "/pull/" + pr.number}>#{pr.number} {pr.title}</External>
            <Status value={pr.state}/>
        </div>
        <div className="repo-line">
            <span>@{pr.author} into {pr.base} · {pr.sha.slice(0,7)} · {pr.filesCount} files</span>
            {open && <Status value={conflict ? "conflicts" : pr.mergeable ? "no conflicts" : "checking"}/>}
            {pr.draft && <Status value="draft"/>}
        </div>
        {open && pr.mergeable == null && <small>GitHub is computing mergeability. Refresh in a few seconds.</small>}
        {builds.error && <small>Build status unavailable. Check GitHub Actions access.</small>}
        {builds.data?.length === 0 && <small>No workflow runs for this commit.</small>}
        {builds.data?.map(run => <div className="repo-line" key={run.id}>
            <External href={web + "/actions/runs/" + run.id}>{run.name}</External>
            <Status value={run.status}/>
        </div>)}
        {pr.files.map(file => <details key={file.name}>
            <summary>{file.name} · +{file.added} / -{file.removed}</summary>
            {file.patch && <pre>{file.patch.split("\n").map((line,i) =>
                <span key={i} data-diff={line[0]}>{line + "\n"}</span>)}</pre>}
            {(!file.patch || file.truncated) && <External href={web + "/pull/" + pr.number + "/files"}>View full change on GitHub</External>}
        </details>)}
        {pr.reviews.map(review => <div key={review.id} className="repo-review">
            <strong>@{review.user}</strong> · {review.state.replaceAll("_"," ")} · {review.sha?.slice(0,7)}
            <p>{review.body}</p>
        </div>)}
        {pr.reviews.length === 100 && <small>Showing the first 100 reviews.</small>}
        {open && contribute && <form onSubmit={e => {
            e.preventDefault();
            post(target + "/reviews", { event, body, sha: pr.sha }, "Review posted on GitHub.");
        }}>
            <textarea aria-label="Review message" placeholder="Write a review for the author" value={body}
                maxLength={10000} required={event !== "APPROVE"} onChange={e => setBody(e.target.value)}/>
            <div className="repo-line">
                <select aria-label="Review decision" value={event} onChange={e => setEvent(e.target.value)}>
                    <option value="COMMENT">Comment</option>
                    {!own && <option value="APPROVE">Approve</option>}
                    {!own && <option value="REQUEST_CHANGES">Request changes</option>}
                </select>
                <button className="repo-primary">Submit review</button>
                {manage && !pr.draft && <button type="button" disabled={!pr.mergeable} onClick={() => {
                    if (confirm("Merge #" + pr.number + " at " + pr.sha.slice(0,7) + " into " + pr.base + " on GitHub?"))
                        post(target + "/merge", { sha: pr.sha, base: pr.base }, "Merged on GitHub.");
                }}>Merge into {pr.base}</button>}
            </div>
        </form>}
    </>;
}

export default function Repository({ project, repo, manage, contribute, login, initialPull }) {
    const [section, setSection] = useState(initialPull ? "pulls" : "files");
    const [branch, setBranch] = useState(repo.base);
    const [file, setFile] = useState("");
    const [pull, setPull] = useState(initialPull);
    const [state, setState] = useState("open");
    const [page, setPage] = useState(1);
    const [version, setVersion] = useState(0);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [failure, setFailure] = useState("");
    const path = "/github/projects/" + project + "/repos/" + repo.id;
    const web = "https://github.com/" + repo.name;
    const params = new URLSearchParams({ page, state });
    if (section === "files") params.set("path", file);
    if (["files","commits","runs"].includes(section)) params.set("ref", branch);
    const url = path + "/" + section + (pull ? "/" + pull : "") + "?" + params;
    const { data, error } = useRepository(url, version);
    const refresh = () => setVersion(value => value + 1);
    const taskLink = id => "/tasks?projectId=" + project + "&task=" + id;
    const next = pull ? page * 25 < data?.filesCount : section === "issues" ? data?.more : data?.length === 25;
    function choose(name, number = null) {
        setSection(name);
        setFile("");
        setPage(1);
        setPull(number);
        setMessage("");
        setFailure("");
    }
    async function post(endpoint, body, success) {
        setBusy(true);
        setMessage("");
        setFailure("");
        try {
            await api.post(endpoint, body);
            setMessage(success);
            refresh();
        } catch (err) {
            setFailure(err.response?.data?.message || "Action failed. Refresh to check GitHub before retrying.");
        } finally { setBusy(false); }
    }

    return <fieldset className="repo-browser" disabled={busy}>
        <legend>{repo.name}</legend>
        <div className="repo-line repo-nav">
            {sections.map(([name, label, Icon]) => <button type="button" key={name} aria-pressed={section === name}
                onClick={() => choose(name)}><Icon size={15}/>{label}</button>)}
            <button type="button" aria-label="Refresh repository" onClick={refresh}><RefreshCw size={15}/></button>
        </div>
        {["files","commits","runs"].includes(section) && <div className="repo-line">
            <button type="button" onClick={() => choose("branches")}><GitBranch size={15}/>{branch}</button>
            {branch !== repo.base && <button type="button" onClick={() => { setBranch(repo.base); choose(section); }}>Return to {repo.base}</button>}
        </div>}
        {["issues","pulls"].includes(section) && !pull && <div className="repo-line">
            {["open","closed"].map(value => <button type="button" key={value} aria-pressed={state === value}
                onClick={() => { setState(value); setPage(1); }}>{value === "open" ? "Open" : "Closed"}</button>)}
        </div>}
        {message && <p role="status">{message}</p>}
        {(failure || error) && <p role="alert">{failure || error}
            {error && section === "runs" && " Check Actions read access."}
            {error && section === "issues" && " Check Issues read and write access."}</p>}
        {!error && !data && <p role="status">Loading from GitHub...</p>}
        {data && section === "files" && <Files data={data} path={file} navigate={setFile} web={web} branch={branch}/>}
        {data && section === "branches" && <>
            {contribute && <form className="repo-line" onSubmit={e => {
                e.preventDefault();
                const name = e.currentTarget.elements.branch.value.trim();
                post(path + "/branches", { name, source: branch }, "Created " + name + " from " + branch + ".");
            }}>
                <input name="branch" aria-label="New branch name" required maxLength={240} placeholder="feature/search"/>
                <button className="repo-primary">Create from {branch}</button>
            </form>}
            {data.map(row => <div className="repo-item" key={row.name}>
                <button type="button" onClick={() => { setBranch(row.name); choose("files"); }}>{row.name}</button>
                {row.main && <Status value="default"/>}{row.protected && <Status value="protected"/>}
                {row.task && <Link to={taskLink(row.task)}>View task</Link>}
                <button type="button" onClick={() => { setBranch(row.name); choose("commits"); }}>{row.sha.slice(0,7)} · History</button>
            </div>)}
        </>}
        {data && section === "commits" && data.map(row => <div key={row.sha} className="repo-item">
            <External href={web + "/commit/" + row.sha}>{row.sha.slice(0,7)} · {row.title}</External>
            <small>{row.author} · {new Date(row.date).toLocaleString()}</small>
        </div>)}
        {data && section === "runs" && data.map(row => <div key={row.id} className="repo-item">
            <External href={web + "/actions/runs/" + row.id}>{row.name}</External>
            <small>{row.sha.slice(0,7)} · {new Date(row.date).toLocaleString()}</small>
            <Status value={row.status}/>
        </div>)}
        {data && section === "pulls" && (pull ?
            <Review key={pull} pr={data} path={path} web={web} manage={manage} contribute={contribute}
                login={login} post={post} close={() => choose("pulls")}/> :
            data.map(row => <div key={row.number} className="repo-item">
                <button type="button" onClick={() => choose("pulls", row.number)}>#{row.number} {row.title}</button>
                <small>{row.head} → {row.base} · @{row.author}</small><Status value={row.state}/>
            </div>))}
        {data && section === "issues" && <>
            {manage && <small>Import creates a task visible to project members. Sync reads issue updates. Publish sends the task title and completion state back to GitHub.</small>}
            {data.items.map(row => {
                const endpoint = path + "/issues/" + row.number;
                return <div key={row.number} className="repo-item">
                    <External href={web + "/issues/" + row.number}>#{row.number} {row.title}</External>
                    {row.task && <Link to={taskLink(row.task)}>View task</Link>}
                    {manage && <button type="button" onClick={() => post(endpoint + "/import", {},
                        row.task ? "Task synchronized." : "Task created.")}>{row.task ? "Sync issue" : "Import task"}</button>}
                    {manage && row.task && <button type="button" onClick={() => {
                        const target = row.task.status === "COMPLETED" ? "closed" : "open";
                        if (confirm("Update GitHub issue #" + row.number + " to " + target + " with the title " + row.task.title + "?"))
                            post(endpoint + "/publish", {}, "Issue updated on GitHub.");
                    }}>Publish</button>}
                </div>;
            })}
        </>}
        {(data?.length === 0 || data?.items?.length === 0) && <p>No {sections.find(item => item[0] === section)[1].toLowerCase()} on this page.</p>}
        {(next || page > 1) && <div className="repo-line">
            <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>{pull ? "Files" : "Page"} {page}</span>
            <button type="button" disabled={!next} onClick={() => setPage(page + 1)}>Next</button>
        </div>}
    </fieldset>;
}
