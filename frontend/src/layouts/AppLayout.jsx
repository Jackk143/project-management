import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "../components/Navbar.jsx";
import Sidebar from "../components/Sidebar.jsx";
import { useWorkspace } from "../services/workspace.js";
import { getUserProjects } from "../services/project.service.js";

export default function AppLayout() {
    const { pathname } = useLocation();
    const [compact, setCompact] = useState(() => localStorage.getItem("pf-compact") === "true");
    const [drawer, setDrawer] = useState(false);
    const [projects, setProjects] = useState([]);
    const [feed, reload] = useWorkspace("feed", true);
    const unread = feed.filter(item => item.unread).length;
    useEffect(() => {
        let active = true;
        const load = () => getUserProjects().then(({ data }) => {
            if (active) setProjects(data.map(entry => entry.project).filter(Boolean));
        }).catch(() => { if (active) setProjects([]); });
        load();
        window.addEventListener("projects-changed", load);
        window.addEventListener("inbox-changed", reload);
        return () => {
            active = false;
            window.removeEventListener("projects-changed", load);
            window.removeEventListener("inbox-changed", reload);
        };
    }, [reload]);
    useEffect(() => {
        if (!drawer) return;
        const close = e => { if (e.key === "Escape") setDrawer(false); };
        document.addEventListener("keydown", close);
        return () => document.removeEventListener("keydown", close);
    }, [drawer]);
    useEffect(() => {
        const size = matchMedia("(max-width: 820px)");
        const reset = () => setDrawer(false);
        size.addEventListener("change", reset);
        return () => size.removeEventListener("change", reset);
    }, []);
    function toggle() {
        if (matchMedia("(max-width: 820px)").matches) setDrawer(!drawer);
        else {
            localStorage.setItem("pf-compact", String(!compact));
            setCompact(!compact);
        }
    }
    return <div className={"app-layout" + (compact ? " compact-nav" : "") + (drawer ? " open-nav" : "")}>
        {drawer && <button className="drawer-shade" aria-label="Close menu" onClick={() => setDrawer(false)} />}
        <Sidebar projects={projects} close={() => setDrawer(false)} unread={unread} />
        <div className="app-main" inert={drawer}>
            <Navbar toggle={toggle} projects={projects} unread={unread} />
            <main className="app-content" key={pathname}><Outlet context={{feed}} /></main>
        </div>
    </div>;
}
