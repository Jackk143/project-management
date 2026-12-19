import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, PanelLeft, Search, X, Folder, SquareCheck, ChevronRight, ArrowUpRight } from "lucide-react";
import { useAuth } from "../context/useAuth.js";
import { useWorkspace } from "../services/workspace.js";

const pages = { dashboard:"Dashboard", projects:"Projects", tasks:"Tasks", planning:"Planning", members:"Members", ai:"AI Assistant", settings:"Settings", inbox:"Inbox" };

function Finder({ projects, close }) {
    const dialog = useRef(null);
    const [tasks,, error] = useWorkspace("overview");
    const [query, search] = useState("");
    const [active, select] = useState(0);
    const navigate = useNavigate();
    useEffect(() => {
        dialog.current.showModal();
        dialog.current.querySelector("input").focus();
    }, []);
    const results = [
        ...Object.entries(pages).map(([slug,title]) => ({ title, path:"/" + slug, type:"Page", icon: ArrowUpRight })),
        ...projects.map(p => ({ title:p.name, path:"/projects/" + p._id, type:"Project", icon: Folder })),
        ...tasks.map(t => ({ title:t.title, path:"/tasks?projectId=" + t.project + "&task=" + t._id, type:"Task", icon: SquareCheck }))
    ].filter(item => item.title.toLowerCase().includes(query.trim().toLowerCase()));
    function press(e) {
        if (!results.length) return;
        if (e.key === "Enter") { e.preventDefault(); close(); navigate(results[active].path); }
        if (["ArrowDown","ArrowUp"].includes(e.key)) {
            e.preventDefault();
            const next = (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
            select(next);
            dialog.current.querySelectorAll("a")[next].scrollIntoView({ block:"nearest" });
        }
    }
    return <dialog className="finder" ref={dialog} onCancel={close} onClick={e => { if (e.target === dialog.current) close(); }} aria-label="Search workspace">
        <div className="finder-input"><Search size={20}/><input placeholder="Find a project, task or page" aria-label="Search workspace" value={query} onChange={e => { search(e.target.value); select(0); }} onKeyDown={press}/>
            <button className="icon-btn" aria-label="Close search" onClick={close}><X size={18}/></button></div>
        <div className="finder-items">
            {error && <p role="alert">{error}</p>}
            {!results.length && <p>No matches. Try a different name.</p>}
            {results.map(({title, path, type, icon: Icon},i) => <Link key={path} to={path} onClick={close} onMouseEnter={() => select(i)} className={active === i ? "picked" : ""}>
                <Icon size={17}/><span>{title}</span><small>{type}</small>
            </Link>)}
        </div>
    </dialog>;
}

export default function Navbar({toggle, projects, unread}) {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const page = useLocation().pathname.split("/")[1];
    useEffect(() => {
        const shortcut = e => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setOpen(value => !value);
            }
        };
        window.addEventListener("keydown", shortcut);
        return () => window.removeEventListener("keydown", shortcut);
    }, []);
    return <header className="app-navbar">
        <button onClick={toggle} className="icon-btn" aria-label="Toggle navigation" aria-controls="navigation"><PanelLeft size={19}/></button>
        <div className="crumb"><span>Workspace</span><ChevronRight size={14}/><strong>{pages[page]}</strong></div>
        <button className="find-trigger" onClick={() => setOpen(true)} aria-label="Search workspace">
            <Search size={17}/><span>Search workspace</span><kbd>Ctrl K</kbd>
        </button>
        <Link className="icon-btn bell" to="/inbox" aria-label={"Inbox, " + unread + " unread"}><Bell size={20}/>{unread > 0 && <i/>}</Link>
        <Link to="/settings" className="profile-link" title={user.name} aria-label="Account settings">
            {user.avatar ? <img alt="" src={user.avatar}/> : user.name.split(" ").slice(0,2).map(word => word[0]).join("").toUpperCase()}
        </Link>
        {open && <Finder projects={projects} close={() => setOpen(false)} />}
    </header>;
}
