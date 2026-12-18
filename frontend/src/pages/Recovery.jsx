import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api.js";
import AuthLayout from "../layouts/AuthLayout.jsx";

export default function Recovery({ send = false }) {
    const { action } = useParams();
    const mode = send ? "send" : action;
    const [message, setMessage] = useState("");
    const [done, setDone] = useState(false);
    const [busy, setBusy] = useState(false);
    const labels = { send: "Send verification email", verify: "Verify email", forgot: "Request reset link", reset: "Reset password" };
    if (!Object.hasOwn(labels, mode)) return <Link to="/login">Sign in</Link>;
    const help = {
        forgot: "Enter your account email. Your reset link will be valid for 30 minutes.",
        reset: "Choose a new password with at least 8 characters.",
        verify: "Confirm this email to receive task invitations."
    };
    const form = done ? <p role="status" className="task-notice">{message}</p> : <form className="account-form" onSubmit={async e => {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        if (mode === "reset" && fields.password !== fields.confirm) {
            setMessage("Passwords do not match.");
            return;
        }
        delete fields.confirm;
        setBusy(true);
        try {
            const response = await api.post("/recovery/" + mode, { ...fields, token: window.location.hash.slice(1) });
            setMessage(response.data.message);
            setDone(true);
        } catch (error) { setMessage(error.response?.data?.message || "Request failed."); }
        finally { setBusy(false); }
    }}>
        {mode === "forgot" && <label>Email<input name="email" type="email" autoComplete="email" placeholder="you@company.com" required /></label>}
        {mode === "reset" && <>
            <label>New password<input name="password" autoComplete="new-password" type="password" minLength={8} required /></label>
            <label>Confirm password<input name="confirm" autoComplete="new-password" type="password" minLength={8} required /></label>
        </>}
        <button className="ui-button ui-button-primary" disabled={busy}>{busy ? "Please wait..." : labels[mode]}</button>
        {message && <p className="auth-error" role="alert">{message}</p>}
    </form>;
    return send ? form : <AuthLayout title={labels[mode]} subtitle={help[mode]}>{form}
        {mode === "reset" && !done && <Link className="forgot-link" to="/account/forgot" onClick={() => setMessage("")}>Request a fresh link</Link>}
        <p className="auth-switch"><Link to="/login">Back to sign in</Link></p></AuthLayout>;
}
