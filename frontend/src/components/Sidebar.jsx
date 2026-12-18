import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";

const navItems = [
    { to: "/dashboard", label: "Dashboard", icon: "D" },
    { to: "/projects", label: "Projects", icon: "P" },
    { to: "/tasks", label: "Tasks", icon: "T" },
    { to: "/members", label: "Members", icon: "M" },
    { to: "/inbox", label: "Inbox", icon: "I" },
    { to: "/ai", label: "AI Assistant", icon: "A" }
];

const Sidebar = () => {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const handleLogout = async () => {
        try {
            await logout();
            navigate("/login");
        } catch {
            window.alert("Sign out failed. Check your connection and try again.");
        }
    };

    return (
        <aside className="app-sidebar">
            <div className="sidebar-brand">
                <div className="sidebar-logo">P</div>
                <span>ProjectFlow</span>
            </div>

            <nav className="sidebar-nav" aria-label="Sidebar navigation">
                {navItems.map((item) => (
                    <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === "/dashboard"}
                        className={({ isActive }) =>
                            `sidebar-link ${isActive ? "active" : ""}`
                        }
                    >
                        <span className="nav-icon">{item.icon}</span>
                        <span>{item.label}</span>
                    </NavLink>
                ))}
            </nav>

            <div className="sidebar-bottom">
                <NavLink
                    to="/settings"
                    className={({ isActive }) =>
                        `sidebar-link ${isActive ? "active" : ""}`
                    }
                >
                    <span className="nav-icon">S</span>
                    <span>Settings</span>
                </NavLink>

                <button
                    type="button"
                    className="sidebar-link sidebar-logout"
                    onClick={handleLogout}
                >
                    <span className="nav-icon">L</span>
                    <span>Logout</span>
                </button>
            </div>
        </aside>
    );
};

export default Sidebar;