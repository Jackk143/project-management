import VerifySignup from "../components/VerifySignup.jsx";
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";
import AuthLayout from "../layouts/AuthLayout.jsx";
import Input from "../components/ui/Input.jsx";
import Button from "../components/ui/Button.jsx";

const Register = () => {
    const navigate = useNavigate();
    const { register, loading } = useAuth();

    const [formData, setFormData] = useState({
        name: "",
        username: "",
        email: "",
        password: ""
    });

    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        setError("");


        try {
            await register(formData);

            setPending(true);
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Registration failed. Please try again."
            );
        }
    };

    if (pending) return <AuthLayout title="Verify your email" subtitle="One last step to create your account">
        <VerifySignup fields={formData} back={() => setPending(false)} complete={() => navigate("/login", { replace: true })} />
    </AuthLayout>;

    return (
        <AuthLayout
            title="Create your account"
            subtitle="Start managing your projects today"
        >
            <form className="auth-form" onSubmit={handleSubmit}>
                {error && (
                    <div className="auth-error">
                        {error}
                    </div>
                )}

                <Input
                    label="Full name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Jatin Sachdeva"
                    required
                />

                <Input
                    label="Username"
                    name="username"
                    value={formData.username}
                    onChange={handleChange}
                    placeholder="jatin"
                    required
                />

                <Input
                    label="Email"
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="you@example.com"
                    required
                />

                <Input
                    label="Password"
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="At least 8 characters"
                    required
                />

                <Button
                    type="submit"
                    disabled={loading}
                >
                    {loading
                        ? "Sending code..."
                        : "Send verification code"}
                </Button>
            </form>

            <p className="auth-switch">
                Already have an account?{" "}
                <Link to="/login">Sign in</Link>
            </p>
        </AuthLayout>
    );
};

export default Register;