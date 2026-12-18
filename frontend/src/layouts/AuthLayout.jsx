const AuthLayout = ({ children, title, subtitle }) => {
    return (
        <div className="auth-page">
            <div className="auth-brand">
                <div className="auth-logo">P</div>
                <span>ProjectFlow</span>
            </div>

            <div className="auth-container">
                <div className="auth-header">
                    <h1>{title}</h1>
                    <p>{subtitle}</p>
                </div>

                {children}
            </div>

            <p className="auth-footer">
                © 2026 ProjectFlow. All rights reserved.
            </p>
        </div>
    );
};

export default AuthLayout;