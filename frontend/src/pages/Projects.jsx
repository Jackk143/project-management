import { useLoad } from "../services/useLoad.js";
import { ProjectIcon } from "../components/Sidebar.jsx";
import { Plus, GitBranch } from "lucide-react";
import { useWorkspace } from "../services/workspace.js";
import { ProjectDates, ProjectSchedule } from "../components/project/ProjectDates.jsx";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Input from "../components/ui/Input.jsx";
import Loading from "../components/ui/Loading.jsx";

import { createProject, getUserProjects } from "../services/project.service.js";

const formatCreatedAt = (value) => {
    if (!value) {
        return "No date";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "No date";
    }

    return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    }).format(date);
};

const getApiErrorMessage = (error, fallback) => {
    if (!error) {
        return fallback;
    }

    if (error.response?.status === 401) {
        return "Your session has expired. Please log in again.";
    }

    if (error.response?.status === 403) {
        return "You are not allowed to create or view projects.";
    }

    if (error.response?.status === 404) {
        return "The project endpoint could not be found.";
    }

    if (error.response?.status >= 500) {
        return "The server encountered an error. Please try again.";
    }

    if (error.message === "Network Error") {
        return "Unable to reach the server. Please check your connection.";
    }

    return error.response?.data?.message || error.message || fallback;
};

const Projects = () => {
    const navigate = useNavigate();
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [params, setParams] = useSearchParams();
    const isModalOpen = params.has("new");
    const [form, setForm] = useState({ name: "", description: "" });
    const [submitLoading, setSubmitLoading] = useState(false);
    const [formError, setFormError] = useState("");

    const [query, search] = useState("");
    const [status, setStatus] = useState("ALL");
    const [tasks] = useWorkspace("overview");
    const visible = projects.filter(({ project }) =>
        (status === "ALL" || project.status === status) &&
        [project.name, project.description].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
    const progress = new Map();
    for (const task of tasks) {
        const count = progress.get(task.project) || { done: 0, total: 0 };
        count.total++;
        if (task.status === "COMPLETED") count.done++;
        progress.set(task.project, count);
    }
    const fetchProjects = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await getUserProjects();
            const data = Array.isArray(response?.data) ? response.data : [];

            setProjects(data);
        } catch (fetchError) {
            console.error("Failed to fetch projects:", fetchError);
            setError(getApiErrorMessage(fetchError, "Failed to load projects."));
            setProjects([]);
        } finally {
            setLoading(false);
        }
    };

    useLoad(() => {
        fetchProjects();
    });

    const openModal = () => {
        setForm({ name: "", description: "" });
        setFormError("");
        setParams({ new: "1" });
    };

    const closeModal = () => {
        if (!submitLoading) {
            setParams({}, { replace: true });
            setForm({ name: "", description: "" });
            setFormError("");
        }
    };

    const handleChange = (event) => {
        const { name, value } = event.target;
        setForm((currentForm) => ({
            ...currentForm,
            [name]: value
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        const trimmedName = form.name.trim();

        if (!trimmedName) {
            setFormError("Project name is required.");
            return;
        }

        try {
            setSubmitLoading(true);
            setFormError("");

            const fields = new FormData(event.currentTarget);
            await createProject({
                startDate: fields.get("startDate"),
                endDate: fields.get("endDate"),
                name: trimmedName,
                description: form.description.trim()
            });

            window.dispatchEvent(new Event("projects-changed"));
            closeModal();
            await fetchProjects();
        } catch (createError) {
            console.error("Failed to create project:", createError);
            setFormError(getApiErrorMessage(createError, "Failed to create project."));
        } finally {
            setSubmitLoading(false);
        }
    };

    return (
        <div className="page-shell">
            <div className="page-header">
                <div>
                    <p className="eyebrow">Workspace</p>
                    <h1>Projects</h1>
                </div>

                <button
                    type="button"
                    className="primary-button inline-button"
                    onClick={openModal}
                >
                    <Plus size={17}/> New Project
                </button>
            </div>

            <div className="work-row project-tools">
                <input type="search" aria-label="Search projects" placeholder="Search projects" value={query} onChange={e => search(e.target.value)} />
                <select aria-label="Project status" value={status} onChange={e => setStatus(e.target.value)}>
                    <option value="ALL">All projects</option><option value="ACTIVE">Active</option>
                    <option value="ARCHIVED">Archived</option>
                </select>
            </div>
            {error && (
                <div className="content-panel project-error-panel" role="alert">
                    <p>{error}</p>
                </div>
            )}

            {loading ? (
                <Card>
                    <Loading text="Loading projects..." />
                </Card>
            ) : visible.length === 0 ? (
                <Card className="project-empty-card">
                    <div className="project-empty-state">
                        <h3>No matching projects</h3>
                        <p>Adjust the filters or create a project.</p>
                    </div>
                </Card>
            ) : (
                <div className="projects-grid">
                    {visible.map(({ project, role }) => (
                        <Card
                            key={project?._id || project?.name}
                            className="project-card"
                        >
                            <button
                                type="button"
                                className="project-card-button"
                                onClick={() => navigate(`/projects/${project?._id}`)}
                            >
                                <div className="project-card-header">
                                    <div>
                                        <ProjectIcon project={project}/>
                                        <h3>{project?.name || "Untitled project"}</h3>
                                    </div>
                                    <span className="project-role-badge">{role || "MEMBER"}</span>
                                </div>

                                <p className="project-description">
                                    {project?.description || "No project description provided."}
                                </p>
                            <ProjectSchedule project={project} />
                                {progress.has(project._id) && <span className="work-row">
                                    <progress value={progress.get(project._id).done} max={progress.get(project._id).total} />
                                    {Math.round(100 * progress.get(project._id).done / progress.get(project._id).total)}% complete
                                </span>}

                                <div className="project-meta">
                                    <div>
                                        <span className="project-meta-label">Created</span>
                                        <strong>{formatCreatedAt(project?.createdAt)}</strong>
                                    </div>
                                    <div>
                                        <span className="project-meta-label">Status</span>
                                        <strong>{project?.status || "ACTIVE"}</strong>
                                    </div>
                                </div>
                            </button>
                            {project?.status === "ACTIVE" && (project.repositories?.length > 0 || ["OWNER","ADMIN"].includes(role)) &&
                                <Link className="project-github" to={"/projects/" + project._id + "?repo=" + (project.repositories?.[0]?.id || "")}>
                                    <GitBranch size={16}/>{project.repositories?.length ? "GitHub workspace" : "Link GitHub repository"}
                                </Link>}
                        </Card>
                    ))}
                </div>
            )}

            {isModalOpen && (
                <div className="project-modal-backdrop" onClick={closeModal}>
                    <div
                        className="project-modal"
                        onClick={(event) => event.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="new-project-title"
                    >
                        <div className="project-modal-header">
                            <div>
                                <p className="eyebrow">Create</p>
                                <h3 id="new-project-title">New Project</h3>
                            </div>

                            <button
                                type="button"
                                className="project-modal-close"
                                onClick={closeModal}
                                aria-label="Close project form"
                            >
                                ×
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="project-form">
                            <Input
                                label="Project name"
                                name="name"
                                value={form.name}
                                onChange={handleChange}
                                placeholder="Enter project name"
                                required
                            />

                            <div className="ui-input-group">
                                <label htmlFor="description">Project description</label>
                                <textarea
                                    id="description"
                                    name="description"
                                    rows="5"
                                    value={form.description}
                                    onChange={handleChange}
                                    placeholder="Add a short description"
                                />
                            </div>

                            <ProjectDates />
                            {formError && (
                                <div className="project-form-error" role="alert">
                                    {formError}
                                </div>
                            )}

                            <div className="project-modal-actions">
                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={closeModal}
                                    disabled={submitLoading}
                                >
                                    Cancel
                                </button>

                                <Button type="submit" disabled={submitLoading}>
                                    {submitLoading ? "Creating..." : "Create project"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Projects;
