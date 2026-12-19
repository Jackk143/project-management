import { useLoad } from "../services/useLoad.js";
import { Plus, Columns3, List, RotateCcw } from "lucide-react";
import { Board, Details } from "../components/TaskWork.jsx";
import { useGitHubPolling } from "../services/useGitHubPolling.js";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Input from "../components/ui/Input.jsx";
import Loading from "../components/ui/Loading.jsx";

import { getUserProjects } from "../services/project.service.js";
import {
    createTask,
    deleteTask,
    getProjectTasks,
    updateTask
} from "../services/task.service.js";
import { getProjectMembers } from "../services/member.service.js";

const STATUS_OPTIONS = ["TODO", "IN_PROGRESS", "IN_REVIEW", "COMPLETED"];
const PRIORITY_OPTIONS = ["LOW", "MEDIUM", "HIGH", "URGENT"];

const formatDate = (value) => {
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

const formatLabel = (value) => {
    if (!value) {
        return "Unassigned";
    }

    return value
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(" ");
};

const getApiErrorMessage = (error, fallback) => {
    if (!error) {
        return fallback;
    }

    if (error.response?.status === 401) {
        return "Your session has expired. Please log in again.";
    }

    if (error.response?.status === 403) {
        return "You do not have permission to perform this action.";
    }

    if (error.response?.status === 404) {
        return "The task or project could not be found.";
    }

    if (error.response?.status >= 500) {
        return "The server encountered an error. Please try again.";
    }

    if (error.message === "Network Error") {
        return "Unable to reach the server. Please check your connection.";
    }

    return error.response?.data?.message || error.message || fallback;
};

const Tasks = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const [projects, setProjects] = useState([]);
    const [tasks, setTasks] = useState([]);
    useGitHubPolling(tasks);
    useEffect(() => {
        function refresh({ detail }) {
            setTasks(rows => rows.map(task => task._id === detail.id
                ? { ...task, development: detail.development, status: detail.status } : task));
        }
        window.addEventListener("development-updated", refresh);
        return () => window.removeEventListener("development-updated", refresh);
    }, []);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");
    const [selectedProjectId, setSelectedProjectId] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [priorityFilter, setPriorityFilter] = useState("ALL");
    const [searchTerm, setSearchTerm] = useState("");
    const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
    const [editingTask, setEditingTask] = useState(null);
    const [taskForm, setTaskForm] = useState({
        title: "",
        description: "",
        project: "",
        status: "TODO",
        priority: "MEDIUM",
        assignedTo: "",
        dueDate: ""
    });
    const [memberOptions, setMemberOptions] = useState([]);
    const [membersLoading, setMembersLoading] = useState(false);
    const [submitLoading, setSubmitLoading] = useState(false);
    const [formError, setFormError] = useState("");

    const projectRoles = useMemo(() => {
        return Object.fromEntries(
            projects.map(({ _id, role }) => [_id, role])
        );
    }, [projects]);

    const loadProjectsAndTasks = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await getUserProjects();
            const memberships = Array.isArray(response?.data) ? response.data : [];
            const userProjects = memberships.map(({ project, role }) => ({
                ...project,
                role
            }));

            setProjects(userProjects);

            const projectIdFromParam = searchParams.get("projectId");
            const nextProjectId = projectIdFromParam && userProjects.some((project) => project._id === projectIdFromParam)
                ? projectIdFromParam
                : "";

            setSelectedProjectId(nextProjectId);

            const taskCollections = await Promise.all(
                userProjects.map(async (project) => {
                    const tasksResponse = await getProjectTasks(project._id);
                    const taskList = Array.isArray(tasksResponse?.data) ? tasksResponse.data : [];

                    return taskList.map((task) => ({
                        ...task,
                        projectId: project._id,
                        projectName: project.name,
                        repositories: project.repositories,
                        projectRole: project.role
                    }));
                })
            );

            setTasks(taskCollections.flat());
        } catch (loadError) {
            console.error("Failed to load tasks:", loadError);
            setError(getApiErrorMessage(loadError, "Failed to load tasks."));
            setTasks([]);
            setProjects([]);
            setSelectedProjectId("");
        } finally {
            setLoading(false);
        }
    };

    useLoad(() => {
        loadProjectsAndTasks();
    }, searchParams.get("projectId"));

    const loadProjectMembers = async (projectId) => {
        if (!projectId) {
            setMemberOptions([]);
            return;
        }

        try {
            setMembersLoading(true);
            const response = await getProjectMembers(projectId);
            const memberList = Array.isArray(response?.data) ? response.data : [];
            setMemberOptions(memberList);
        } catch (loadMemberError) {
            console.error("Failed to load project members:", loadMemberError);
            setMemberOptions([]);
        } finally {
            setMembersLoading(false);
        }
    };

    const getTaskPermission = (projectId) => {
        const role = projectRoles[projectId] || "VIEWER";
        return {
            canCreate: role !== "VIEWER",
            canEdit: role !== "VIEWER",
            canDelete: ["OWNER", "ADMIN"].includes(role)
        };
    };

    const openCreateModal = async () => {
        const projectId = selectedProjectId || projects.find(p => p.role !== "VIEWER")?._id || "";

        setEditingTask(null);
        setTaskForm({
            title: "",
            description: "",
            project: projectId,
            status: "TODO",
            priority: "MEDIUM",
            assignedTo: "",
            dueDate: ""
        });
        setFormError("");
        setIsTaskModalOpen(true);

        if (projectId) {
            await loadProjectMembers(projectId);
        }
    };

    const openEditModal = async (task) => {
        const projectId = task.projectId;

        setEditingTask(task);
        setTaskForm({
            title: task.title || "",
            description: task.description || "",
            project: projectId,
            status: task.status || "TODO",
            priority: task.priority || "MEDIUM",
            assignedTo: task.inviteEmail && ["OWNER","ADMIN"].includes(task.projectRole) ? "pending" : task.assignedTo?._id || "",
            dueDate: task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : ""
        });
        setFormError("");
        setIsTaskModalOpen(true);
        await loadProjectMembers(projectId);
    };

    const closeTaskModal = () => {
        setIsTaskModalOpen(false);
        setEditingTask(null);
        setFormError("");
        setTaskForm({
            title: "",
            description: "",
            project: selectedProjectId || projects[0]?._id || "",
            status: "TODO",
            priority: "MEDIUM",
            assignedTo: "",
            dueDate: ""
        });
    };

    const handleTaskFormChange = (event) => {
        const { name, value } = event.target;
        setTaskForm((currentForm) => ({
            ...currentForm,
            [name]: value
        }));
    };

    const submitTask = async (event) => {
        event.preventDefault();

        const trimmedTitle = taskForm.title.trim();
        const targetProjectId = taskForm.project || selectedProjectId || projects[0]?._id;

        if (!trimmedTitle) {
            setFormError("Task title is required.");
            return;
        }

        if (!targetProjectId) {
            setFormError("Please select a project before creating a task.");
            return;
        }

        try {
            setSubmitLoading(true);
            setFormError("");

            setNotice("");
            const byEmail = taskForm.assignedTo === "email";
            const payload = {
                title: trimmedTitle,
                description: taskForm.description.trim(),
                priority: taskForm.priority,
                status: taskForm.status,
                ...(byEmail ? { inviteEmail: taskForm.email.trim() }
                    : taskForm.assignedTo === "pending" ? {} : { assignedTo: taskForm.assignedTo || null }),
                dueDate: taskForm.dueDate || null
            };

            let result;
            if (editingTask) {
                if (!editingTask.inviteEmail && payload.assignedTo === (editingTask.assignedTo?._id || null)) delete payload.assignedTo;
                result = await updateTask(editingTask._id, payload);
            } else {
                result = await createTask(targetProjectId, payload);
            }

            if (byEmail) setNotice(result.data.delivery === "failed"
                ? "Task saved, but email delivery failed. Edit the task to retry."
                : result.data.delivery === "assigned" ? "Member assigned and notified." : "Invitation sent. Assignment is pending acceptance.");
            if (focusId && !editingTask) setSearchParams({ projectId: targetProjectId });
            closeTaskModal();
            await loadProjectsAndTasks();
        } catch (submitError) {
            console.error("Failed to save task:", submitError);
            setFormError(submitError.response?.data?.message || getApiErrorMessage(submitError, "Failed to save task."));
        } finally {
            setSubmitLoading(false);
        }
    };

    const handleDeleteTask = async (taskId) => {
        if (!window.confirm("Are you sure you want to delete this task?")) {
            return;
        }

        try {
            await deleteTask(taskId);
            await loadProjectsAndTasks();
        } catch (deleteError) {
            console.error("Failed to delete task:", deleteError);
            setError(getApiErrorMessage(deleteError, "Failed to delete task."));
        }
    };

    const [saving, setSaving] = useState(null);
    async function changeField(taskId, field, value) {
        if (saving) return;
        const previous = tasks.find(t => t._id === taskId)?.[field];
        const apply = next => setTasks(rows => rows.map(t => t._id === taskId ? { ...t, [field]: next } : t));
        setSaving(taskId);
        setError("");
        apply(value);
        try {
            await updateTask(taskId, { [field]: value });
        } catch (err) {
            apply(previous);
            setError(getApiErrorMessage(err, "Could not save the change."));
        } finally { setSaving(null); }
    }
    const handleStatusUpdate = (id, status) => changeField(id, "status", status);
    const handlePriorityUpdate = (id, priority) => changeField(id, "priority", priority);

    const [board, setBoard] = useState(false);
    const [person, setPerson] = useState("");
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [deadline, setDeadline] = useState("");
    const assignees = new Map(tasks.filter(t => t.assignedTo).map(t => [t.assignedTo._id, t.assignedTo.name]));
    const focusId = searchParams.get("task");
    const activeStatus = searchParams.get("status") || (searchParams.has("open") ? "OPEN" : statusFilter);
    const filterCount = [selectedProjectId, activeStatus !== "ALL", priorityFilter !== "ALL", person, deadline].filter(Boolean).length;
    const filteredTasks = useMemo(() => {
        return tasks.filter((task) => {
            if (focusId) return task._id === focusId;
            const matchesProject = !selectedProjectId || task.projectId === selectedProjectId;
            const matchesStatus = activeStatus === "ALL" || (activeStatus === "OPEN" && task.status !== "COMPLETED") || task.status === activeStatus;
            const matchesPriority = priorityFilter === "ALL" || task.priority === priorityFilter;
            const matchesSearch = !searchTerm || task.title.toLowerCase().includes(searchTerm.toLowerCase()) || (task.description || "").toLowerCase().includes(searchTerm.toLowerCase());

            if (person && (task.assignedTo?._id || "none") !== person) return false;
            const due = task.dueDate?.slice(0, 10);
            if (deadline === "none" && due) return false;
            if (deadline === "late" && (!due || due >= new Date().toISOString().slice(0,10) || task.status === "COMPLETED")) return false;
            return matchesProject && matchesStatus && matchesPriority && matchesSearch;
        });
    }, [tasks, selectedProjectId, activeStatus, priorityFilter, searchTerm, person, deadline, focusId]);

    return (
        <div className="page-shell">
            <div className="page-header">
                <div>
                    <p className="eyebrow">Workspace</p>
                    <h1>Tasks</h1>
                </div>

                <Button type="button" onClick={openCreateModal} disabled={selectedProjectId ? !getTaskPermission(selectedProjectId).canCreate : !projects.some(p => p.role !== "VIEWER")}>
                    <Plus size={17}/> New Task
                </Button>
            </div>

            {notice && <p className="task-notice" role="status">{notice}</p>}
            {error && (
                <div className="content-panel task-error-panel" role="alert">
                    <p>{error}</p>
                </div>
            )}

            <div className="work-row task-tools">
                <div className="switcher">
                    <button aria-pressed={!board} onClick={() => setBoard(false)}><List size={16}/>Table view</button>
                    <button aria-pressed={board} onClick={() => setBoard(true)}><Columns3 size={16}/>Board view</button>
                </div>
                {!focusId && <input type="search" aria-label="Search tasks" value={searchTerm}
                    placeholder="Search tasks" onChange={event => setSearchTerm(event.target.value)} />}
                {(focusId || filterCount > 0 || searchTerm) && <button className="clear-filters" onClick={() => {
                    setPerson(""); setDeadline(""); setStatusFilter("ALL"); setPriorityFilter("ALL");
                    setSearchTerm(""); setSelectedProjectId(""); setSearchParams({});
                }}><RotateCcw size={14}/> {focusId ? "Show all tasks" : "Reset"}</button>}
                {!focusId && <button className="filter-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
                    {filtersOpen ? "Hide filters" : "Filters"}{filterCount > 0 && " (" + filterCount + ")"}
                </button>}
            </div>
            {!focusId && filtersOpen && <Card className="task-filters-card">
                <div className="task-filters">
                    <div className="task-filter-field">
                        <label htmlFor="project-filter">Project</label>
                        <select
                            id="project-filter"
                            value={selectedProjectId}
                            onChange={(event) => {
                                const nextProjectId = event.target.value;
                                setStatusFilter(activeStatus);
                                setSelectedProjectId(nextProjectId);
                                setSearchParams(nextProjectId ? { projectId: nextProjectId } : {});
                            }}
                        >
                            <option value="">All projects</option>
                            {projects.map((project) => (
                                <option key={project._id} value={project._id}>
                                    {project.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="task-filter-field">
                        <label htmlFor="status-filter">Status</label>
                        <select
                            id="status-filter"
                            value={activeStatus}
                            onChange={event => {
                                setStatusFilter(event.target.value);
                                setSearchParams(selectedProjectId ? { projectId: selectedProjectId } : {});
                            }}
                        >
                            <option value="ALL">All</option>
                            <option value="OPEN">Open tasks</option>
                            {STATUS_OPTIONS.map((status) => (
                                <option key={status} value={status}>
                                    {formatLabel(status)}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="task-filter-field">
                        <label htmlFor="priority-filter">Priority</label>
                        <select
                            id="priority-filter"
                            value={priorityFilter}
                            onChange={(event) => setPriorityFilter(event.target.value)}
                        >
                            <option value="ALL">All</option>
                            {PRIORITY_OPTIONS.map((priority) => (
                                <option key={priority} value={priority}>
                                    {formatLabel(priority)}
                                </option>
                            ))}
                        </select>
                    </div>


                <label className="task-filter-field">Assignee<select aria-label="Assignee" value={person} onChange={e => setPerson(e.target.value)}>
                    <option value="">All assignees</option><option value="none">Unassigned</option>
                    {[...assignees].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
                </select></label>
                <label className="task-filter-field">Deadline<select aria-label="Deadline" value={deadline} onChange={e => setDeadline(e.target.value)}>
                    <option value="">All deadlines</option><option value="late">Overdue</option><option value="none">No date</option>
                </select></label>

                </div>
            </Card>}

            {loading ? (
                <Card>
                    <Loading text="Loading tasks..." />
                </Card>
            ) : projects.length === 0 ? (
                <Card className="task-empty-card">
                    <div className="task-empty-state">
                        <h3>No projects available</h3>
                        <p>Create a project first to start tracking tasks.</p>
                    </div>
                </Card>
            ) : filteredTasks.length === 0 ? (
                <Card className="task-empty-card">
                    <div className="task-empty-state">
                        <h3>No tasks match your filters</h3>
                        <p>Try adjusting the project, status, priorities, or search criteria.</p>
                    </div>
                </Card>
            ) : board ? (
                <Board saving={saving} tasks={filteredTasks} statuses={STATUS_OPTIONS} move={handleStatusUpdate} permission={getTaskPermission} />
            ) : (
                <Card className="task-table-card">
                    <div className="task-table-wrapper">
                        <table className="task-table">
                            <thead>
                                <tr>
                                    <th>Task</th>
                                    <th>Project</th>
                                    <th>Status</th>
                                    <th>Priority</th>
                                    <th>Assignee</th>
                                    <th>Due date</th>
                                    <th>Created</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredTasks.map((task) => {
                                    const permissions = getTaskPermission(task.projectId);
                                    const assigneeName = task.inviteEmail ? (new Date(task.inviteUntil) < new Date() ? "Invite expired" : "Invite pending") : task.assignedTo?.name || task.assignedTo?.username || "Unassigned";

                                    return (
                                        <tr key={task._id}>
                                            <td>
                                                <div className="task-title-cell">
                                                    <strong>{task.title}</strong>
                                                    <Details task={task} edit={permissions.canEdit} />
                                                    {task.description && <small>{task.description}</small>}
                                                </div>
                                            </td>
                                            <td>{task.projectName}</td>
                                            <td>
                                                {permissions.canEdit ? (
                                                    <select
                                                        aria-label={"Status for " + task.title}
                                                        disabled={!!saving} data-state={task.status}
                                                        value={task.status}
                                                        onChange={(event) => handleStatusUpdate(task._id, event.target.value)}
                                                        className="task-inline-select"
                                                    >
                                                        {STATUS_OPTIONS.map((status) => (
                                                            <option key={status} value={status}>
                                                                {formatLabel(status)}
                                                            </option>
                                                        ))}
                                                    </select>
                                                ) : (
                                                    <span className="task-badge task-status-badge">{formatLabel(task.status)}</span>
                                                )}
                                            </td>
                                            <td>
                                                {permissions.canEdit ? (
                                                    <select
                                                        aria-label={"Priority for " + task.title}
                                                        disabled={!!saving} data-state={task.priority}
                                                        value={task.priority}
                                                        onChange={(event) => handlePriorityUpdate(task._id, event.target.value)}
                                                        className="task-inline-select"
                                                    >
                                                        {PRIORITY_OPTIONS.map((priority) => (
                                                            <option key={priority} value={priority}>
                                                                {formatLabel(priority)}
                                                            </option>
                                                        ))}
                                                    </select>
                                                ) : (
                                                    <span className="task-badge task-priority-badge">{formatLabel(task.priority)}</span>
                                                )}
                                            </td>
                                            <td>{assigneeName}</td>
                                            <td>{formatDate(task.dueDate)}</td>
                                            <td>{formatDate(task.createdAt)}</td>
                                            <td>
                                                <div className="task-action-group">
                                                    {permissions.canEdit && (
                                                        <button
                                                            type="button"
                                                            className="task-action-button"
                                                            onClick={() => openEditModal(task)}
                                                        >
                                                            Edit
                                                        </button>
                                                    )}
                                                    {permissions.canDelete && (
                                                        <button
                                                            type="button"
                                                            className="task-action-button task-action-delete"
                                                            onClick={() => handleDeleteTask(task._id)}
                                                        >
                                                            Delete
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {isTaskModalOpen && (
                <div className="task-modal-backdrop" onClick={closeTaskModal}>
                    <div
                        className="task-modal"
                        onClick={(event) => event.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="task-modal-title"
                    >
                        <div className="task-modal-header">
                            <div>
                                <p className="eyebrow">Task</p>
                                <h3 id="task-modal-title">{editingTask ? "Edit task" : "New task"}</h3>
                            </div>

                            <button
                                type="button"
                                className="task-modal-close"
                                onClick={closeTaskModal}
                                aria-label="Close task form"
                            >
                                ×
                            </button>
                        </div>

                        <form className="task-form" onSubmit={submitTask}>
                            <Input
                                label="Title"
                                name="title"
                                value={taskForm.title}
                                onChange={handleTaskFormChange}
                                placeholder="Task title"
                                required
                            />

                            <div className="ui-input-group">
                                <label htmlFor="task-description">Description</label>
                                <textarea
                                    id="task-description"
                                    name="description"
                                    value={taskForm.description}
                                    onChange={handleTaskFormChange}
                                    placeholder="Task description"
                                    rows="4"
                                />
                            </div>

                            <div className="task-form-grid">
                                <div className="task-field-group">
                                    <label htmlFor="task-project">Project</label>
                                    <select
                                        id="task-project"
                                        disabled={!!editingTask}
                                        name="project"
                                        value={taskForm.project}
                                        onChange={async (event) => {
                                            const nextProjectId = event.target.value;
                                            setTaskForm((currentForm) => ({
                                                ...currentForm,
                                                project: nextProjectId,
                                                assignedTo: ""
                                            }));
                                            if (nextProjectId) {
                                                await loadProjectMembers(nextProjectId);
                                            }
                                        }}
                                    >
                                        {projects.filter(project => project.role !== "VIEWER").map((project) => (
                                            <option key={project._id} value={project._id}>
                                                {project.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="task-field-group">
                                    <label htmlFor="task-status">Status</label>
                                    <select
                                        id="task-status"
                                        name="status"
                                        value={taskForm.status}
                                        onChange={handleTaskFormChange}
                                    >
                                        {STATUS_OPTIONS.map((status) => (
                                            <option key={status} value={status}>
                                                {formatLabel(status)}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="task-form-grid">
                                <div className="task-field-group">
                                    <label htmlFor="task-priority">Priority</label>
                                    <select
                                        id="task-priority"
                                        name="priority"
                                        value={taskForm.priority}
                                        onChange={handleTaskFormChange}
                                    >
                                        {PRIORITY_OPTIONS.map((priority) => (
                                            <option key={priority} value={priority}>
                                                {formatLabel(priority)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="task-field-group">
                                    <label htmlFor="task-assignee">Assignee</label>
                                    <select
                                        id="task-assignee"
                                        name="assignedTo"
                                        value={taskForm.assignedTo}
                                        onChange={handleTaskFormChange}
                                        disabled={membersLoading || !taskForm.project}
                                    >
                                        <option value="">Unassigned</option>
                                        {taskForm.assignedTo === "pending" && <option value="pending">Keep pending invitation</option>}
                                        {["OWNER","ADMIN"].includes(projectRoles[taskForm.project]) &&
                                            <option value="email">Invite by email...</option>}
                                        {memberOptions.map((member) => (
                                            <option key={member._id || member.user?._id} value={member.user?._id || member.userId || ""}>
                                                {member.user?.name || member.user?.username || "Unknown user"}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {taskForm.assignedTo === "email" && <div className="task-field-group invite-box">
                                <label htmlFor="invite-email">Recipient email</label>
                                <input id="invite-email" name="email" type="email" required maxLength={254}
                                    placeholder="teammate@company.com" value={taskForm.email || ""} onChange={handleTaskFormChange} />
                                <small>Existing members are assigned immediately. Others have seven days to accept and join the entire project as a member.</small>
                            </div>}
                            <div className="task-field-group">
                                <label htmlFor="task-due-date">Due date</label>
                                <input
                                    id="task-due-date"
                                    type="date"
                                    name="dueDate"
                                    value={taskForm.dueDate}
                                    onChange={handleTaskFormChange}
                                />
                            </div>

                            {formError && (
                                <div className="task-form-error" role="alert">
                                    {formError}
                                </div>
                            )}

                            <div className="task-modal-actions">
                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={closeTaskModal}
                                    disabled={submitLoading}
                                >
                                    Cancel
                                </button>

                                <Button type="submit" disabled={submitLoading}>
                                    {submitLoading ? "Saving..." : editingTask ? "Save task" : "Create task"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Tasks;
