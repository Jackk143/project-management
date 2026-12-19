import { InviteReceipt } from "../components/Workspace.jsx";
import { useLoad } from "../services/useLoad.js";
import { useMemo, useState } from "react";

import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Input from "../components/ui/Input.jsx";
import Loading from "../components/ui/Loading.jsx";

import { getUserProjects } from "../services/project.service.js";
import {
    addMember,
    getProjectMembers,
    removeMember,
    updateMemberRole
} from "../services/member.service.js";

const ROLE_OPTIONS = ["ADMIN", "MEMBER", "VIEWER"];

const formatRole = (value) => {
    if (!value) {
        return "Member";
    }

    return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
};

const getInitials = (name = "", username = "") => {
    const source = name?.trim() || username?.trim() || "U";

    return source
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || "")
        .join("") || "U";
};

const getApiErrorMessage = (error, fallback) => {
    if (!error) {
        return fallback;
    }

    if (error.response?.status === 401) {
        return "Your session has expired. Please log in again.";
    }

    if (error.response?.status === 403) {
        return "You do not have permission to manage this project.";
    }

    if (error.response?.status === 404) {
        return "This project or member could not be found.";
    }

    if (error.response?.status >= 500) {
        return "The server encountered an error. Please try again.";
    }

    if (error.message === "Network Error") {
        return "Unable to reach the server. Please check your connection.";
    }

    return error.response?.data?.message || error.message || fallback;
};

const Members = () => {
    const [projects, setProjects] = useState([]);
    const [selectedProjectId, setSelectedProjectId] = useState("");
    const [selectedProjectRole, setSelectedProjectRole] = useState("VIEWER");
    const [members, setMembers] = useState([]);
    const [loadingProjects, setLoadingProjects] = useState(true);
    const [membersLoading, setMembersLoading] = useState(false);
    const [error, setError] = useState("");
    const [memberError, setMemberError] = useState("");
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [memberToRemove, setMemberToRemove] = useState(null);
    const [memberQuery, setMemberQuery] = useState("");
    const [receipt, setReceipt] = useState(null);
    const [memberForm, setMemberForm] = useState({ userId: "", role: "MEMBER" });
    const [submitting, setSubmitting] = useState(false);
    const [removing, setRemoving] = useState(false);

    const canManageMembers = useMemo(
        () => ["OWNER", "ADMIN"].includes(selectedProjectRole),
        [selectedProjectRole]
    );

    const fetchProjects = async () => {
        try {
            setLoadingProjects(true);
            setError("");

            const response = await getUserProjects();
            const projectData = Array.isArray(response?.data) ? response.data : [];

            setProjects(projectData);

            if (projectData.length > 0) {
                const firstProject = projectData[0];
                const firstProjectId = firstProject?.project?._id;
                const firstProjectRole = firstProject?.role || "VIEWER";

                setSelectedProjectId((currentId) => {
                    if (currentId && projectData.some((project) => project.project?._id === currentId)) {
                        return currentId;
                    }

                    return firstProjectId || "";
                });
                setSelectedProjectRole(firstProjectRole);
            } else {
                setSelectedProjectId("");
                setSelectedProjectRole("VIEWER");
            }
        } catch (loadError) {
            console.error("Failed to load projects for members page:", loadError);
            setProjects([]);
            setSelectedProjectId("");
            setSelectedProjectRole("VIEWER");
            setError(getApiErrorMessage(loadError, "Failed to load projects."));
        } finally {
            setLoadingProjects(false);
        }
    };

    const fetchMembers = async (projectId) => {
        if (!projectId) {
            setMembers([]);
            return;
        }

        try {
            setMembersLoading(true);
            setMemberError("");

            const response = await getProjectMembers(projectId);
            setMembers(Array.isArray(response?.data) ? response.data : []);
        } catch (loadMembersError) {
            console.error("Failed to load project members:", loadMembersError);
            setMembers([]);
            setMemberError(getApiErrorMessage(loadMembersError, "Failed to load members."));
        } finally {
            setMembersLoading(false);
        }
    };

    useLoad(() => {
        fetchProjects();
    });

    useLoad(() => {
        if (!selectedProjectId) {
            setMembers([]);
            return;
        }

        const activeProject = projects.find((project) => project.project?._id === selectedProjectId);
        setSelectedProjectRole(activeProject?.role || "VIEWER");
        fetchMembers(selectedProjectId);
    }, selectedProjectId);

    const handleProjectChange = (event) => {
        const nextProjectId = event.target.value;
        setMemberQuery("");
        setSelectedProjectId(nextProjectId);

        const nextProject = projects.find((project) => project.project?._id === nextProjectId);
        setSelectedProjectRole(nextProject?.role || "VIEWER");
    };

    const handleMemberFormChange = (event) => {
        const { name, value } = event.target;
        setMemberForm((currentForm) => ({
            ...currentForm,
            [name]: value
        }));
    };

    const handleAddMember = async (event) => {
        event.preventDefault();

        if (!selectedProjectId) {
            setMemberError("Select a project before adding a member.");
            return;
        }

        const trimmedUserId = memberForm.userId.trim();

        if (!trimmedUserId) {
            setMemberError("Email or username is required.");
            return;
        }

        try {
            setSubmitting(true);
            setMemberError("");

            const response = await addMember(selectedProjectId, {
                identifier: trimmedUserId,
                role: memberForm.role
            });
            setReceipt({ ...response.data, projectId: selectedProjectId });
            window.dispatchEvent(new Event("invited"));


            setIsAddModalOpen(false);
            setMemberForm({ userId: "", role: "MEMBER" });
            await fetchMembers(selectedProjectId);
        } catch (addError) {
            console.error("Failed to add member:", addError);
            setMemberError(getApiErrorMessage(addError, "Failed to add member."));
        } finally {
            setSubmitting(false);
        }
    };

    const handleUpdateRole = async (memberUserId, role) => {
        if (!selectedProjectId) {
            return;
        }

        try {
            setMemberError("");
            await updateMemberRole(selectedProjectId, memberUserId, { role });
            await fetchMembers(selectedProjectId);
        } catch (updateError) {
            console.error("Failed to update member role:", updateError);
            setMemberError(getApiErrorMessage(updateError, "Failed to update member role."));
        }
    };

    const handleRemoveClick = (member) => {
        setMemberToRemove(member);
        setIsConfirmOpen(true);
    };

    const handleRemoveMember = async () => {
        if (!selectedProjectId || !memberToRemove) {
            return;
        }

        try {
            setRemoving(true);
            setMemberError("");

            await removeMember(selectedProjectId, memberToRemove.user?._id);
            setIsConfirmOpen(false);
            setMemberToRemove(null);
            await fetchMembers(selectedProjectId);
        } catch (removeError) {
            console.error("Failed to remove member:", removeError);
            setMemberError(getApiErrorMessage(removeError, "Failed to remove member."));
        } finally {
            setRemoving(false);
        }
    };

    const selectedProjectName = useMemo(() => {
        const selectedProject = projects.find((project) => project.project?._id === selectedProjectId);
        return selectedProject?.project?.name || "Selected project";
    }, [projects, selectedProjectId]);

    const matches = members.filter(({ user }) =>
        [user?.name, user?.username, user?.email].join(" ").toLowerCase().includes(memberQuery.trim().toLowerCase())
    );

    return (
        <div className="page-shell members-page-shell">
            <div className="page-header">
                <div>
                    <p className="eyebrow">Workspace</p>
                    <h1>Members</h1>

                </div>
            </div>

            <InviteReceipt key={receipt?._id} result={receipt} projectId={selectedProjectId} dismiss={() => setReceipt(null)} />

            {error && (
                <div className="content-panel project-error-panel" role="alert">
                    <p>{error}</p>
                </div>
            )}

            {loadingProjects ? (
                <Card>
                    <Loading text="Loading projects..." />
                </Card>
            ) : projects.length === 0 ? (
                <Card className="project-empty-card">
                    <div className="project-empty-state">
                        <h3>No projects available</h3>
                        <p>Create a project to start adding members.</p>
                    </div>
                </Card>
            ) : (
                <>
                    <Card className="member-project-card">
                        <div className="member-project-header">
                            <div className="member-project-picker">
                                <label htmlFor="project-select">Project</label>
                                <select
                                    id="project-select"
                                    value={selectedProjectId}
                                    onChange={handleProjectChange}
                                >
                                    {projects.map(({ project, role }) => (
                                        <option key={project?._id} value={project?._id}>
                                            {project?.name || "Untitled project"} ({role || "VIEWER"})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {canManageMembers && (
                                <Button type="button" variant="primary" onClick={() => setIsAddModalOpen(true)}>
                                    Invite member
                                </Button>
                            )}
                        </div>
                    </Card>

                    {memberError && (
                        <div className="member-error-panel" role="alert">
                            {memberError}
                        </div>
                    )}

                    <Card className="member-list-card">
                        <div className="members-header-row">
                            <div>
                                <p className="eyebrow small-eyebrow">Team members</p>
                                <h3>{selectedProjectName}</h3>
                            </div>
                            <div className="work-row">

                                <input type="search" aria-label="Find a member" placeholder="Find a member" value={memberQuery}
                                    onChange={e => setMemberQuery(e.target.value)} />
                            </div>
                        </div>

                        {membersLoading ? (
                            <Loading text="Loading members..." />
                        ) : members.length === 0 ? (
                            <div className="member-empty-state">
                                <p>No members yet for this project.</p>
                            </div>
                        ) : (
                            <div className="members-list">
                                {!matches.length && <p>No members match your search.</p>}
                                {matches.map((member) => {
                                    const user = member.user || {};
                                    const memberRole = member.role || "MEMBER";
                                    const displayName = user.name || user.username || "Unknown user";
                                    const username = user.username;
                                    const email = user.email || "No email";
                                    const initials = getInitials(displayName, username);
                                    const isRoleEditable = canManageMembers && memberRole !== "OWNER";

                                    return (
                                        <div key={member._id || user._id} className="member-row-item">
                                            <div className="member-row-main">
                                                <div className="member-avatar">{initials}</div>

                                                <div className="member-profile-info">
                                                    <strong>{displayName}</strong>
                                                    {username && <small>@{username}</small>}
                                                    <small>{email}</small>
                                                </div>
                                            </div>

                                            <div className="member-row-actions">
                                                {isRoleEditable ? (
                                                    <select
                                                        value={memberRole}
                                                        className="member-role-select"
                                                        aria-label={`Change role for ${displayName}`}
                                                        onChange={(event) => handleUpdateRole(user._id, event.target.value)}
                                                    >
                                                        {ROLE_OPTIONS.map((role) => (
                                                            <option key={role} value={role}>
                                                                {role}
                                                            </option>
                                                        ))}
                                                    </select>
                                                ) : (
                                                    <span className="member-role-badge">{formatRole(memberRole)}</span>
                                                )}

                                                {isRoleEditable && (
                                                    <button
                                                        type="button"
                                                        className="member-remove-button"
                                                        onClick={() => handleRemoveClick(member)}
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
                </>
            )}

            {isAddModalOpen && (
                <div className="project-modal-backdrop" onClick={() => setIsAddModalOpen(false)}>
                    <div
                        className="project-modal"
                        onClick={(event) => event.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="add-member-title"
                    >
                        <div className="project-modal-header">
                            <div>
                                <p className="eyebrow">Add</p>
                                <h3 id="add-member-title">Invite member</h3>
                            </div>

                            <button
                                type="button"
                                className="project-modal-close"
                                onClick={() => setIsAddModalOpen(false)}
                                aria-label="Close add member form"
                            >
                                ×
                            </button>
                        </div>

                        <form className="project-form" onSubmit={handleAddMember}>
                            <Input
                                label="Email or username"
                                name="userId"
                                value={memberForm.userId}
                                onChange={handleMemberFormChange}
                                placeholder="Email address or existing username"
                                required
                            />

                            <div className="member-role-field">
                                <label htmlFor="new-member-role">Role</label>
                                <select
                                    id="new-member-role"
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

                            <div className="project-modal-actions">
                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() => setIsAddModalOpen(false)}
                                    disabled={submitting}
                                >
                                    Cancel
                                </button>

                                <Button type="submit" disabled={submitting}>
                                    {submitting ? "Inviting..." : "Invite member"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {isConfirmOpen && memberToRemove && (
                <div className="project-modal-backdrop" onClick={() => setIsConfirmOpen(false)}>
                    <div
                        className="project-modal"
                        onClick={(event) => event.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="remove-member-title"
                    >
                        <div className="project-modal-header">
                            <div>
                                <p className="eyebrow">Confirm</p>
                                <h3 id="remove-member-title">Remove member</h3>
                            </div>
                        </div>

                        <p className="settings-copy">
                            Are you sure you want to remove <strong>{memberToRemove.user?.name || memberToRemove.user?.username || "this member"}</strong> from this project?
                        </p>

                        <div className="project-modal-actions">
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={() => setIsConfirmOpen(false)}
                                disabled={removing}
                            >
                                Cancel
                            </button>

                            <Button type="button" variant="danger" onClick={handleRemoveMember} disabled={removing}>
                                {removing ? "Removing..." : "Remove member"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Members;
