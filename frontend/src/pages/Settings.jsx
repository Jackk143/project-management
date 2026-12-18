import api from "../services/api.js";
import Recovery from "./Recovery.jsx";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Loading from "../components/ui/Loading.jsx";

import { useAuth } from "../context/useAuth.js";

const formatDate = (value) => {
    if (!value) {
        return "Not available";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Not available";
    }

    return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    }).format(date);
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

function AccountForm({ user }) {
    const { updateProfile, changePassword } = useAuth();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const [saved, setSaved] = useState(false);

    async function submit(event) {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        setError("");
        setSaved(false);
        setPending(true);
        try {
            if (user) {
                await updateProfile(fields);
                setSaved(true);
            } else {
                const { currentPassword, newPassword, confirm } = fields;
                if (newPassword !== confirm) {
                    setError("Passwords do not match.");
                    return;
                }
                await changePassword({ currentPassword, newPassword });
            }
        } catch (err) {
            setError(err.response?.data?.message || "Unable to save. Please try again.");
        } finally {
            setPending(false);
        }
    }

    return (
        <form className="account-form" onSubmit={submit} onChange={() => setSaved(false)}>
            {user ? (
                <>
                    <label>Full name<input name="name" defaultValue={user.name} maxLength={100} autoComplete="name" required /></label>
                    <label>Username<input name="username" defaultValue={user.username} minLength={3} maxLength={30} autoComplete="username" required /></label>
                </>
            ) : (
                <>
                    <p className="settings-copy">Use at least 8 characters. You will need to sign in again on all devices.</p>
                    <label>Current password<input type="password" name="currentPassword" autoComplete="current-password" required /></label>
                    <label>New password<input type="password" name="newPassword" minLength={8} autoComplete="new-password" required /></label>
                    <label>Confirm new password<input type="password" name="confirm" autoComplete="new-password" required /></label>
                </>
            )}
            {error && <p className="settings-error" role="alert">{error}</p>}
            {saved && <p role="status">Profile saved.</p>}
            <Button type="submit" disabled={pending}>
                {pending ? "Saving..." : user ? "Save profile" : "Change password and sign out"}
            </Button>
        </form>
    );
}

const Settings = () => {
    const navigate = useNavigate();
    const { user, loading, logout } = useAuth();
    const [logoutLoading, setLogoutLoading] = useState(false);
    const [logoutError, setLogoutError] = useState("");

    const handleLogout = async () => {
        try {
            setLogoutLoading(true);
            setLogoutError("");

            await logout();
            navigate("/login", { replace: true });
        } catch (error) {
            console.error("Logout failed:", error);
            setLogoutError("Logout failed. Please try again.");
        } finally {
            setLogoutLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="page-shell">
                <Card>
                    <Loading text="Loading your profile..." />
                </Card>
            </div>
        );
    }

    if (!user) {
        return (
            <div className="page-shell">
                <Card className="settings-empty-card">
                    <div className="settings-empty-state">
                        <h3>Profile unavailable</h3>
                        <p>Your session is not active. Please sign in again.</p>
                    </div>
                </Card>
            </div>
        );
    }

    const fullName = user.name || "User";
    const username = user.username || "unknown";
    const email = user.email || "No email available";
    const accountId = user._id || "N/A";
    const createdAt = user.createdAt || null;

    return (
        <div className="page-shell settings-page">
            <div className="page-header">
                <div>
                    <p className="eyebrow">Account</p>
                    <h1>Settings</h1>
                </div>
            </div>

            <div className="settings-grid">
                <Card className="settings-card settings-account-card">
                    <div className="settings-card-header">
                        {user.avatar ? <img className="settings-avatar" src={user.avatar} alt="Profile" /> :
                            <div className="settings-avatar">{getInitials(fullName, username)}</div>}
                        <div>
                            <h3>{fullName}</h3>
                            <p>@{username}</p>
                        </div>
                    </div>

                    <div className="settings-detail-list">
                        <AccountForm user={user} />
                        <form className="work-row" onSubmit={async e => {
                            e.preventDefault();
                            try {
                                await api.post("/auth/avatar", new FormData(e.currentTarget));
                                window.location.reload();
                            } catch (error) { window.alert(error.response?.data?.message || "Image upload failed."); }
                        }}>
                            <label>Profile picture (PNG or JPEG, 2 MB)<input type="file" name="file" accept="image/jpeg,image/png" required /></label>
                            <button>Upload picture</button>
                        </form>
                        <div className="settings-detail-item">
                            <span className="settings-label">Email</span>
                            <strong>{email}</strong>
                            {user.emailVerified ? <span>Verified</span> : <Recovery send />}
                        </div>
                    </div>
                </Card>

                <Card className="settings-card settings-account-meta-card">
                    <div className="settings-card-header compact">
                        <div>
                            <p className="eyebrow small-eyebrow">Account</p>
                            <h3>Account information</h3>
                        </div>
                    </div>

                    <div className="settings-meta-grid">
                        <div className="settings-meta-item">
                            <span className="settings-label">Account ID</span>
                            <strong>{accountId}</strong>
                        </div>

                        <div className="settings-meta-item">
                            <span className="settings-label">Member since</span>
                            <strong>{formatDate(createdAt)}</strong>
                        </div>

                        <div className="settings-meta-item full-width">
                            <span className="settings-label">Status</span>
                            <strong>Active</strong>
                        </div>
                    </div>
                </Card>

                <Card className="settings-card settings-section-card">
                    <div className="settings-card-header compact">
                        <div>
                            <p className="eyebrow small-eyebrow">Security</p>
                            <h3>Change password</h3>
                        </div>
                    </div>

                    <AccountForm />
                </Card>

                <Card className="settings-card settings-section-card">
                    <div className="settings-card-header compact">
                        <div>
                            <p className="eyebrow small-eyebrow">Session</p>
                            <h3>Sign out</h3>
                        </div>
                    </div>

                    <p className="settings-copy">
                        End the current authenticated session and return to the login screen.
                    </p>

                    {logoutError && (
                        <div className="settings-error" role="alert">
                            {logoutError}
                        </div>
                    )}

                    <Button
                        type="button"
                        variant="secondary"
                        onClick={handleLogout}
                        disabled={logoutLoading}
                    >
                        {logoutLoading ? "Logging out..." : "Logout"}
                    </Button>
                </Card>
            </div>
        </div>
    );
};

export default Settings;
