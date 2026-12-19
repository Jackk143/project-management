import { useEffect, useState } from "react";
import { useAuth } from "../context/useAuth.js";

export default function VerifySignup({ fields, back, complete }) {
    const { register } = useAuth();
    const [code, setCode] = useState("");
    const [wait, setWait] = useState(60);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    useEffect(() => {
        if (!wait) return;
        const timer = setTimeout(() => setWait(wait - 1), 1000);
        return () => clearTimeout(timer);
    }, [wait]);

    async function submit(resend) {
        setBusy(true);
        setError("");
        try {
            await register(resend ? fields : { ...fields, otp: code });
            if (resend) { setCode(""); setWait(60); }
            else await complete();
        } catch (err) {
            setError(err.response?.data?.message || "Verification failed. Please try again.");
        } finally { setBusy(false); }
    }
    return <form className="account-form" onSubmit={e => { e.preventDefault(); submit(false); }}>
        <p>Enter the six-digit code sent to <strong>{fields.email}</strong>. It expires in 10 minutes.</p>
        <label>Verification code<input name="otp" autoComplete="one-time-code" inputMode="numeric"
            pattern="[0-9]{6}" maxLength={6} value={code} onChange={e => setCode(e.target.value)} required /></label>
        {error && <p role="alert" className="auth-error">{error}</p>}
        <button disabled={busy} className="ui-button ui-button-primary">Verify and create account</button>
        <button type="button" disabled={busy || wait > 0} className="ui-button ui-button-secondary" onClick={() => submit(true)}>
            {wait ? "Resend code in " + wait + "s" : "Resend code"}
        </button>
        <button type="button" disabled={busy} className="ui-button ui-button-secondary" onClick={back}>Back to registration</button>
    </form>;
}
