import { useEffect, useRef } from "react";
import api from "./api.js";
import { useAuth } from "../context/useAuth.js";

export function useGitHubPolling(tasks) {
    const { user } = useAuth();
    const pending = useRef([]);
    useEffect(() => {
        pending.current = tasks.filter(task => {
            const dev = task.development;
            const allowed = ["OWNER", "ADMIN"].includes(task.projectRole) ||
                (task.projectRole === "MEMBER" && task.assignedTo?._id === user._id);
            return allowed && dev?.ready && dev.phase !== "MERGED" &&
                task.repositories?.some(repo => repo.id === dev.repo);
        });
    }, [tasks, user._id]);
    useEffect(() => {
        let cursor = 0;
        let timer;
        const controller = new AbortController();
        const { signal } = controller;
        async function poll() {
            try {
                if (document.hidden || !pending.current.length) return;
                const { data } = await api.get("/github/session", { signal });
                if (!data.login || !data.polling) return;
                const rows = pending.current;
                for (let i = 0; i < Math.min(5, rows.length); i++) {
                    const task = rows[cursor++ % rows.length];
                    const path = "/github/projects/" + task.projectId + "/tasks/" + task._id + "/refresh";
                    try {
                        const response = await api.post(path, { repo: task.development.repo }, { signal });
                        if (!signal.aborted) window.dispatchEvent(new CustomEvent("development-updated", { detail: response.data }));
                    } catch (error) {
                        if (signal.aborted || error.response?.status === 429) return;
                    }
                }
            } catch {
                // Retry temporary connection failures on the next cycle.
            } finally {
                if (!signal.aborted) timer = setTimeout(poll, 60000);
            }
        }
        timer = setTimeout(poll, 60000);
        return () => {
            controller.abort();
            clearTimeout(timer);
        };
    }, []);
}

