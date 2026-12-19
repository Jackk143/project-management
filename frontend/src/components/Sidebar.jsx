import { Link, NavLink, useNavigate } from "react-router-dom";
import { LayoutDashboard, FolderKanban, SquareCheckBig, Users, Inbox, Sparkles, Settings2, LogOut, X } from "lucide-react";
import { useAuth } from "../context/useAuth.js";
import { CalendarRange } from "lucide-react";

const items = [
    ["/dashboard","Dashboard",LayoutDashboard], ["/projects","Projects",FolderKanban],
    ["/tasks","Tasks",SquareCheckBig], ["/planning","Planning",CalendarRange], ["/members","Members",Users],
    ["/inbox","Inbox",Inbox], ["/ai","AI Assistant",Sparkles]
];

export function Brand() {
    return <div className="pf-brand"><img src="/projectflow.svg" alt="" width="34" height="34" /><span>ProjectFlow</span></div>;
}

export function ProjectIcon({ project }) {
    const index = [...project.name].reduce((sum,c) => sum + c.charCodeAt(0), 0) % 5;
    return <span className={"project-icon hue-" + index} aria-hidden="true">{project.name.slice(0,1).toUpperCase()}</span>;
}

export default function Sidebar({ close, projects, unread }) {
    const { logout } = useAuth();
    const navigate = useNavigate();
    async function signOut() {
        try { await logout(); navigate("/login"); }
        catch { window.alert("Sign out failed. Please try again."); }
    }
    return <aside className="app-sidebar" id="navigation">
        <div className="side-head"><Brand /><button className="icon-btn mobile-close" onClick={close} aria-label="Close navigation"><X /></button></div>
        <nav className="sidebar-nav" aria-label="Workspace">
            <small>Workspace</small>
            {items.map(([path,label,Icon]) => <NavLink key={path} className="sidebar-link" to={path} onClick={close} title={label} aria-label={label}>
                <Icon size={19} /><span>{label}</span>{path === "/inbox" && unread > 0 && <b>{unread}</b>}
            </NavLink>)}
        </nav>
        <nav className="sidebar-nav side-projects" aria-label="Active projects">
            <small>Active projects</small>
            {projects.filter(p => p.status !== "ARCHIVED").slice(0,5).map(p =>
                <NavLink className="sidebar-link" to={"/projects/" + p._id} key={p._id} onClick={close}>
                    <ProjectIcon project={p} /><span>{p.name}</span>
                </NavLink>)}
            <Link to="/projects?new=1" className="sidebar-link side-add" onClick={close}>+ Add project</Link>
        </nav>
        <div className="sidebar-bottom">
            <NavLink className="sidebar-link" title="Settings" aria-label="Settings" to="/settings" onClick={close}><Settings2 size={19}/><span>Settings</span></NavLink>
            <button className="sidebar-link" title="Sign out" aria-label="Sign out" onClick={signOut}><LogOut size={19}/><span>Sign out</span></button>
        </div>
    </aside>;
}
