import { Insights } from "../components/Workspace.jsx";
import { useEffect, useState } from "react";

import api from "../services/api.js";

const priorityMap = {
    LOW: "Low",
    MEDIUM: "Medium",
    HIGH: "High",
    URGENT: "Urgent"
};

const projectStatusMap = {
    ACTIVE: "On track",
    ARCHIVED: "Archived"
};

const formatDueDate = (value) => {
    if (!value) {
        return "No due date";
    }

    const parsedDate = new Date(value);

    if (Number.isNaN(parsedDate.getTime())) {
        return "No due date";
    }

    return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    }).format(parsedDate);
};

const Dashboard = () => {
    const [stats, setStats] = useState([
        { label: "Projects", value: "--", note: "Loading" },
        { label: "Tasks", value: "--", note: "Loading" },
        { label: "Team", value: "--", note: "Loading" },
        { label: "Completion", value: "--", note: "Loading" }
    ]);
    const [pipelines, setPipelines] = useState([]);
    const [upcomingTasks, setUpcomingTasks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let isMounted = true;

        const loadDashboardData = async () => {
            try {
                setLoading(true);
                setError("");

                const { data } = await api.get("/projects/dashboard");
                const { projects: projectDetails, count, completed, memberCount } = data;

                if (!isMounted) {
                    return;
                }

                if (projectDetails.length === 0) {
                    setStats([
                        { label: "Projects", value: "0", note: "No projects" },
                        { label: "Tasks", value: "0", note: "No tasks yet" },
                        { label: "Team", value: "0", note: "No members yet" },
                        { label: "Completion", value: "0%", note: "No tasks completed" }
                    ]);
                    setPipelines([]);
                    setUpcomingTasks([]);
                    return;
                }

                const completionPercentage = count ? Math.round(completed / count * 100) : 0;

                const pipelineProjects = projectDetails.map(({ project, role }) => ({
                    name: project?.name ?? "Untitled project",
                    owner: role === "OWNER" ? "Owner" : role,
                    status: projectStatusMap[project?.status] ?? "On track"
                }));

                const upcoming = data.upcoming.map((task) => ({
                        title: task.title || "Untitled task",
                        due: formatDueDate(task.dueDate),
                        priority: priorityMap[task.priority] ?? "Medium"
                    }));

                setStats([
                    {
                        label: "Projects",
                        value: String(projectDetails.length),
                        note: projectDetails.length === 1 ? "1 project" : `${projectDetails.length} projects`
                    },
                    {
                        label: "Tasks",
                        value: String(count),
                        note: count === 1 ? "1 task total" : `${count} tasks total`
                    },
                    {
                        label: "Team",
                        value: String(memberCount),
                        note: memberCount === 1 ? "1 member on the team" : `${memberCount} members on the team`
                    },
                    {
                        label: "Completion",
                        value: `${completionPercentage}%`,
                        note: completionPercentage >= 80
                            ? "On track"
                            : completionPercentage >= 50
                                ? "Steady progress"
                                : completionPercentage > 0
                                    ? "Needs attention"
                                    : "No tasks completed yet"
                    }
                ]);

                setPipelines(pipelineProjects);
                setUpcomingTasks(upcoming);
            } catch (loadError) {
                console.error("Failed to load dashboard data:", loadError);

                if (isMounted) {
                    setStats([
                        { label: "Projects", value: "--", note: "Unavailable" },
                        { label: "Tasks", value: "--", note: "Unavailable" },
                        { label: "Team", value: "--", note: "Unavailable" },
                        { label: "Completion", value: "--", note: "Unavailable" }
                    ]);
                    setPipelines([]);
                    setUpcomingTasks([]);
                    setError("We couldn't load the dashboard data. Please refresh or try again.");
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        loadDashboardData();

        return () => {
            isMounted = false;
        };
    }, []);

    const renderEmptyState = (message) => (
        <div
            style={{
                padding: "1rem 0",
                color: "#667085",
                fontSize: "0.95rem"
            }}
        >
            {message}
        </div>
    );

    return (
        <div className="page-shell">
            <div className="page-header">
                <div>
                    <p className="eyebrow">Overview</p>
                    <h1>Dashboard</h1>
                </div>

                <button type="button" className="primary-button inline-button">
                    New project
                </button>
            </div>

            {error && (
                <div
                    className="content-panel"
                    style={{
                        marginBottom: "1rem",
                        borderColor: "#f8d7da",
                        background: "#fff5f5",
                        color: "#b42318"
                    }}
                >
                    <p style={{ margin: 0 }}>{error}</p>
                </div>
            )}

            {loading ? (
                <div className="content-panel" style={{ marginBottom: "1rem" }}>
                    <p style={{ margin: 0 }}>Loading dashboard data...</p>
                </div>
            ) : null}

            <div className="stats-grid">
                {stats.map((stat) => (
                    <div className="stat-card" key={stat.label}>
                        <p>{stat.label}</p>
                        <h2>{stat.value}</h2>
                        <span>{stat.note}</span>
                    </div>
                ))}
            </div>

            <Insights />
            <div className="dashboard-grid">
                <section className="content-panel">
                    <div className="panel-header">
                        <h3>Project pipeline</h3>
                        <span className="link-button">View all</span>
                    </div>

                    <div className="list-stack">
                        {pipelines.length > 0
                            ? pipelines.map((item) => (
                                <div key={item.name} className="list-row">
                                    <div>
                                        <strong>{item.name}</strong>
                                        <small>{item.owner}</small>
                                    </div>
                                    <span className="status-badge status-neutral">{item.status}</span>
                                </div>
                            ))
                            : renderEmptyState("No projects yet.")}
                    </div>
                </section>

                <section className="content-panel">
                    <div className="panel-header">
                        <h3>Upcoming tasks</h3>
                        <span className="link-button">This week</span>
                    </div>

                    <div className="list-stack">
                        {upcomingTasks.length > 0
                            ? upcomingTasks.map((task) => (
                                <div key={`${task.title}-${task.due}`} className="task-row">
                                    <div>
                                        <strong>{task.title}</strong>
                                        <small>{task.due}</small>
                                    </div>
                                    <span className="priority-pill">{task.priority}</span>
                                </div>
                            ))
                            : renderEmptyState("No upcoming tasks.")}
                    </div>
                </section>
            </div>
        </div>
    );
};

export default Dashboard;