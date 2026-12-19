import { useCallback, useEffect, useState } from "react";
import api from "./api.js";

export function useWorkspace(path, poll = false) {
    const [rows, setRows] = useState([]);
    const [error, setError] = useState("");
    const [revision, refresh] = useState(0);
    useEffect(() => {
        if (!path) return;
        let active = true;
        const load = () => api.get("/workspace/" + path).then(({ data }) => {
            if (active) { setRows(data); setError(""); }
        }).catch(() => { if (active) setError("Could not load updates."); });
        load();
        const timer = poll && setInterval(load, 30000);
        const reload = () => refresh(n => n + 1);
        window.addEventListener("invited", reload);
        return () => {
            active = false;
            clearInterval(timer);
            window.removeEventListener("invited", reload);
        };
    }, [path, revision, poll]);
    const retry = useCallback(() => refresh(n => n + 1), []);
    return [rows, retry, error];
}

export async function run(action) {
    try { await action(); }
    catch (error) { window.alert(error.response?.data?.message || "Unable to save changes."); }
}

