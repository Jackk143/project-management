import { InviteReceipt } from "../components/Workspace.jsx";
import { useLoad } from "../services/useLoad.js";
import { TeamTools } from "../components/Workspace.jsx";
import { ProjectDates, ProjectSchedule } from "../components/project/ProjectDates.jsx";
import { useState } from "react";
import api from "../services/api.js";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import ProjectFilesSection from "../components/project/ProjectFilesSection.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Input from "../components/ui/Input.jsx";
import Loading from "../components/ui/Loading.jsx";

import { useAuth } from "../context/useAuth.js";
import { getProjectById } from "../services/project.service.js";
import { Repositories } from "../components/GitHub.jsx";
import {
    addMember,
    getProjectMembers,
    removeMember,
    updateMemberRole
} from "../services/member.service.js";

const ROLE_OPTIONS = ["ADMIN", "MEMBER", "VIEWER"];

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

const formatRole = (value) => {
    if (!value) {
        return "Member";
    }

    return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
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
        return "This project could not be found.";
    }

    if (error.response?.status >= 500) {
        return "The server encountered an error. Please try again.";
    }

    if (error.message === "Network Error") {
        return "Unable to reach the server. Please check your connection.";
    }

    return error.response?.data?.message || error.message || fallback;
};

const ProjectDetails = () => {
    const { projectId } = useParams();
    const [query, setQuery] = useSearchParams();
    const view = query.get("view");
    const section = query.has("repo") || query.has("github") ? "GitHub"
        : ["Team", "Files", "GitHub"].includes(view) ? view : "Overview";
    const navigate = useNavigate();
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");

    async function saveProject(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setSaving(true);
        setSaveError("");
        try {
            const result = await api.patch("/projects/" + projectId, Object.fromEntries(form));
            setProject(result.data.data);
            window.dispatchEvent(new Event("projects-changed"));
        } catch (error) {
            setSaveError(error.response?.data?.message || "Could not update project.");
        } finally {
            setSaving(false);
        }
    }

    async function deleteProject() {
        if (!window.confirm("Permanently delete " + project.name + " and all its tasks and files?")) return;
        setSaving(true);
        setSaveError("");
        try {
            await api.delete("/projects/" + projectId);
            window.dispatchEvent(new Event("projects-changed"));
            navigate("/projects", { replace: true });
        } catch (error) {
            setSaveError(error.response?.data?.message || "Could not finish deletion. Retry after checking storage.");
        } finally {
            setSaving(false);
        }
    }
    const { user } = useAuth();
    const [project, setProject] = useState(null);
    const [currentUserRole, setCurrentUserRole] = useState("VIEWER");
    const [members, setMembers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [membersLoading, setMembersLoading] = useState(true);
    const [error, setError] = useState("");
    const [memberError, setMemberError] = useState("");
    const [receipt, setReceipt] = useState(null);
    const [memberForm, setMemberForm] = useState({
        userId: "",
        role: "MEMBER"
    });
    const [isAddingMember, setIsAddingMember] = useState(false);

    const canManageMembers = ["OWNER", "ADMIN"].includes(currentUserRole);

    const loadProject = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await getProjectById(projectId);
            const projectData = response?.data?.project || response?.data || null;
            const role = response?.data?.role || "VIEWER";

            setProject(projectData);
            setCurrentUserRole(role);
        } catch (loadError) {
            console.error("Failed to load project details:", loadError);
            setError(getApiErrorMessage(loadError, "Failed to load project details."));
        } finally {
            setLoading(false);
        }
    };

    const loadMembers = async () => {
        try {
            setMembersLoading(true);
            setMemberError("");

            const response = await getProjectMembers(projectId);
            setMembers(Array.isArray(response?.data) ? response.data : []);
        } catch (loadMembersError) {
            console.error("Failed to load project members:", loadMembersError);
            setMemberError(getApiErrorMessage(loadMembersError, "Failed to load members."));
            setMembers([]);
        } finally {
            setMembersLoading(false);
        }
    };

    useLoad(() => {
        loadProject();
        loadMembers();
    }, projectId);

    const handleMemberFormChange = (event) => {
        const { name, value } = event.target;
        setMemberForm((currentForm) => ({
            ...currentForm,
            [name]: value
        }));
    };

    const handleAddMember = async (event) => {
        event.preventDefault();

        const trimmedUserId = memberForm.userId.trim();

        if (!trimmedUserId) {
            setMemberError("Email or username is required.");
            return;
        }

        try {
            setIsAddingMember(true);
            setMemberError("");

            const response = await addMember(projectId, {
                identifier: trimmedUserId,
                role: memberForm.role
            });
            setReceipt({ ...response.data, projectId: projectId });
            window.dispatchEvent(new Event("invited"));

            setMemberForm({
                userId: "",
                role: "MEMBER"
            });

            await loadMembers();
        } catch (addMemberError) {
            console.error("Failed to add member:", addMemberError);
            setMemberError(getApiErrorMessage(addMemberError, "Failed to add member."));
        } finally {
            setIsAddingMember(false);
        }
    };

    const handleUpdateRole = async (memberUserId, role) => {
        try {
            setMemberError("");
            await updateMemberRole(projectId, memberUserId, { role });
            await loadMembers();
        } catch (updateError) {
            console.error("Failed to update member role:", updateError);
            setMemberError(getApiErrorMessage(updateError, "Failed to update member role."));
        }
    };

    const handleRemoveMember = async (memberUserId) => {
        try {
            setMemberError("");
            await removeMember(projectId, memberUserId);
            await loadMembers();
        } catch (removeError) {
            console.error("Failed to remove member:", removeError);
            setMemberError(getApiErrorMessage(removeError, "Failed to remove member."));
        }
    };

    return (
        <div className="page-shell">
            <div className="page-header">
                <div>
                    <p className="eyebrow">Project</p>
                    <h1>{project?.name || "Project details"}</h1>

                </div>

                <Link to={"/planning?projectId=" + projectId} className="primary-button inline-button">Open planner</Link>
                <Link to="/projects" className="secondary-button inline-button project-back-link">
                    Back to projects
                </Link>
            </div>

            {error && (
                <div className="content-panel project-error-panel" role="alert">
                    <p>{error}</p>
                </div>
            )}

            {loading ? (
                <Card>
                    <Loading text="Loading project..." />
                </Card>
            ) : project ? (
                <>
                    <nav className="project-sections" aria-label="Project sections">
                        {["Overview","Team","Files","GitHub"].map(label =>
                            <button key={label} aria-pressed={section === label}
                                onClick={() => setQuery({ view:label })}>{label}</button>)}
                        <Link to={"/tasks?projectId=" + projectId}>Tasks</Link>
                    </nav>
                    {section === "GitHub" && (canManageMembers || project.repositories?.length ?
                    <Repositories key={projectId} project={project} manage={canManageMembers} role={currentUserRole} />
                        : <p>No repository linked to this project.</p>)}
                    {section === "Overview" && <div className="project-detail-grid">
                        <Card className="project-summary-card">
                            <div className="project-summary-header">
                                <span className="project-label">Overview</span>
                                {project.status && (
                                    <span className="project-role-badge">{project.status}</span>
                                )}
                            </div>



                            <p className="project-description">
                                {project.description || "No project description provided."}
                            </p>
                            <ProjectSchedule project={project} />

                            {canManageMembers && (
                                <details className="project-edit">
                                    <summary>Manage project</summary>
                                    <form key={project._id} onSubmit={saveProject}>
                                        <label>Name<input name="name" defaultValue={project.name} maxLength={100} required /></label>
                                        <label>Description<textarea name="description" defaultValue={project.description} maxLength={1000} /></label>
                                        <ProjectDates project={project} />
                                        <label>Status<select name="status" defaultValue={project.status}>
                                            <option value="ACTIVE">Active</option>
                                            <option value="ARCHIVED">Archived</option>
                                        </select></label>
                                        {saveError && <p role="alert">{saveError}</p>}
                                        <Button type="submit" disabled={saving}>Save changes</Button>
                                        {currentUserRole === "OWNER" && (
                                            <Button variant="secondary" disabled={saving} onClick={deleteProject}>Delete project</Button>
                                        )}
                                    </form>
                                </details>
                            )}
                            <div className="project-detail-meta">
                                <div>
                                    <span className="project-meta-label">Created</span>
                                    <strong>{formatDate(project.createdAt)}</strong>
                                </div>
                                <div>
                                    <span className="project-meta-label">Role</span>
                                    <strong>{formatRole(currentUserRole)}</strong>
                                </div>
                            </div>
                        </Card>

                        <Card className="project-summary-card project-people">
                            <h3>Team</h3>
                            {members.slice(0,5).map(member => <div key={member._id || member.user?._id}>
                                <strong>{member.user?.name || member.user?.username}</strong>
                                <span className="member-role-badge">{formatRole(member.role)}</span>
                            </div>)}
                            <button className="secondary-button" onClick={() => setQuery({view:"Team"})}>View team ({members.length})</button>
                            <details><summary>Project ID</summary>{projectId}</details>
                        </Card>
                    </div>}
                    {section === "Files" &&
                    <ProjectFilesSection
                        projectId={projectId}
                        currentUserRole={currentUserRole}
                        currentUserId={user?._id}
                    />

                    }
                    {section === "Team" && <>
                    <InviteReceipt key={receipt?._id} result={receipt} projectId={projectId} dismiss={() => setReceipt(null)} />
                    <TeamTools key={projectId} id={projectId} role={currentUserRole} members={members} />
                    <Card className="members-card">
                        <div className="members-header">
                            <div>
                                <p className="eyebrow small-eyebrow">Access</p>
                                <h3>Members</h3>
                            </div>

                            {canManageMembers && (
                                <button
                                    type="button"
                                    className="project-secondary-button"
                                    onClick={() => {
                                        setMemberError("");
                                        document.querySelector('.member-form input[name="userId"]')?.focus();
                                    }}
                                >
                                    Invite member
                                </button>
                            )}
                        </div>

                        {memberError && (
                            <div className="project-form-error" role="alert">
                                {memberError}
                            </div>
                        )}

                        {canManageMembers && (
                            <form className="member-form" onSubmit={handleAddMember}>
                                <div className="member-form-row">
                                    <Input
                                        label="Email or username"
                                        name="userId"
                                        value={memberForm.userId}
                                        onChange={handleMemberFormChange}
                                        placeholder="Email address or existing username"
                                    />

                                    <div className="member-role-field">
                                        <label htmlFor="member-role">Role</label>
                                        <select
                                            id="member-role"
                                            name="role"
                                            value={memberForm.role}
                                            onChange={handleMemberFormChange}
                                        >
                                            {ROLE_OPTIONS.map((role) => (
                                                <option key={role} value={role}>
                                                    {role}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="member-form-actions">
                                    <Button type="submit" disabled={isAddingMember}>
                                        {isAddingMember ? "Inviting..." : "Invite member"}
                                    </Button>
                                </div>
                            </form>
                        )}

                        {membersLoading ? (
                            <Loading text="Loading members..." />
                        ) : members.length === 0 ? (
                            <div className="member-empty-state">
                                <p>No members yet for this project.</p>
                            </div>
                        ) : (
                            <div className="member-list">
                                {members.map((member) => {
                                    const user = member.user || {};
                                    const memberRole = member.role || "MEMBER";
                                    const displayName = user.name || user.username || "Unknown user";
                                    const email = user.email || user.username || "No email";
                                    const initials = (displayName || "U")
                                        .split(" ")
                                        .slice(0, 2)
                                        .map((part) => part[0])
                                        .join("")
                                        .toUpperCase();
                                    const canEditMember = canManageMembers && memberRole !== "OWNER";

                                    return (
                                        <div key={member._id || user._id} className="member-row">
                                            <div className="member-main">
                                                <div className="member-avatar">{initials}</div>
                                                <div>
                                                    <strong>{displayName}</strong>
                                                    <small>{email}</small>
                                                </div>
                                            </div>

                                            <div className="member-actions">
                                                {canEditMember && (
                                                    <select
                                                        value={memberRole}
                                                        onChange={(event) => handleUpdateRole(user._id, event.target.value)}
                                                        className="member-role-select"
                                                        aria-label={`Change role for ${displayName}`}
                                                    >
                                                        {ROLE_OPTIONS.map((role) => (
                                                            <option key={role} value={role}>
                                                                {role}
                                                            </option>
                                                        ))}
                                                    </select>
                                                )}

                                                <span className="member-role-badge">{formatRole(memberRole)}</span>

                                                {canEditMember && (
                                                    <button
                                                        type="button"
                                                        className="member-remove-button"
                                                        onClick={() => handleRemoveMember(user._id)}
                                                    >
                                                        Remove
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </Card>
                    </>}
                </>
            ) : null}
        </div>
    );
};

export default ProjectDetails;
