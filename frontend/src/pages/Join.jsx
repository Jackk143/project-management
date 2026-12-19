import VerifySignup from "../components/VerifySignup.jsx";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../services/api.js";
import { useAuth } from "../context/useAuth.js";
import AuthLayout from "../layouts/AuthLayout.jsx";

export default function Join() {
    const { hash } = useLocation();
    return <Invitation key={hash} token={hash.slice(1)} />;
}

function Invitation({ token }) {
    const { user, loading, register, login, logout } = useAuth();
    const navigate = useNavigate();
    const [invite, setInvite] = useState(null);
    const [pending, setPending] = useState(null);
    const [signup, setSignup] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    useEffect(() => {
        api.post("/workspace/guest/preview", { token }).then(({ data }) => setInvite(data))
            .catch(err => setError(err.response?.data?.message || "Unable to open invitation."));
    }, [token]);

    async function run(fn) {
        setBusy(true);
        setError("");
        try { await fn(); }
        catch (err) { setError(err.response?.data?.message || "Request failed. Please retry."); }
        finally { setBusy(false); }
    }
    function authenticate(event) {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        run(async () => {
            if (signup) {
                await register({ ...fields, email: invite.email });
                setPending({ ...fields, email: invite.email });
                return;
            }
            await login({ email: invite.email, password: fields.password });
        });
    }
    function respond(action) {
        run(async () => {
            const { data } = await api.post("/workspace/guest/" + action, { token });
            navigate(action === "accept" ? "/projects/" + data.projectId : "/projects", { replace: true });
        });
    }
    if (pending) return <AuthLayout title="Verify your email" subtitle={invite.project.name}>
        <VerifySignup fields={pending} back={() => setPending(null)} complete={async () => {
            setPending(null);
            setSignup(false);
            await run(() => login({ email: pending.email, password: pending.password }));
        }} />
    </AuthLayout>;
    return <AuthLayout title={invite?.project.name || "Project invitation"}
        subtitle={invite ? "Invited as " + invite.role + " / " + invite.email : "Open your invitation to continue."}>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {invite && !loading && (!user ? <form className="account-form" onSubmit={authenticate}>
            <label>Email<input value={invite.email} readOnly autoComplete="email" /></label>
            {signup && <>
                <label>Full name<input name="name" required maxLength={100} /></label>
                <label>Username<input name="username" required minLength={3} maxLength={30} /></label>
            </>}
            <label>Password<input name="password" type="password" minLength={signup ? 8 : 1}
                autoComplete={signup ? "new-password" : "current-password"} required /></label>
            <button className="ui-button ui-button-primary" disabled={busy}>{signup ? "Send verification code" : "Sign in"}</button>
            <button className="ui-button ui-button-secondary" type="button" onClick={() => { setSignup(!signup); setError(""); }}>
                {signup ? "Already registered? Sign in" : "Create an account"}
            </button>
        </form> : user.email.toLowerCase() !== invite.email ?
            <button className="ui-button ui-button-secondary" disabled={busy} onClick={() => run(logout)}>Switch to the invited account</button> :
            <div className="account-form">
                <p>Accept to access this project as {invite.role}. This invitation expires on {new Date(invite.expiresAt).toLocaleDateString()}.</p>
                <button disabled={busy} className="ui-button ui-button-primary" onClick={() => respond("accept")}>Accept and join project</button>
                <button disabled={busy} className="ui-button ui-button-secondary" onClick={() => respond("decline")}>Decline</button>
            </div>)}
    </AuthLayout>;
}
