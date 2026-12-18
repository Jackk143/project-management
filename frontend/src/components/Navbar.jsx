import { useAuth } from "../context/useAuth.js";

const Navbar = () => {
    const { user } = useAuth();

    return (
        <header className="app-navbar">
            <div className="navbar-left">
                <button type="button" className="sidebar-toggle" aria-label="Open menu">
                    Menu
                </button>
            </div>

            <div className="navbar-right">
                <button type="button" className="notification-button" aria-label="Notifications">
                    Alerts
                </button>

                <div className="navbar-user">
                    <div className="user-avatar">
                        {user?.name?.charAt(0).toUpperCase() || "U"}
                    </div>

                    <div className="navbar-user-info">
                        <strong>{user?.name || "User"}</strong>
                        <span>{user?.email || ""}</span>
                    </div>
                </div>
            </div>
        </header>
    );
};

export default Navbar;