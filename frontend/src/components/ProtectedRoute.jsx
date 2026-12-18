import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";
import Loading from "./ui/Loading.jsx";

const ProtectedRoute = () => {
    const { isAuthenticated, loading } = useAuth();

    if (loading) {
        return <Loading text="Checking your session..." />;
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    return <Outlet />;
};

export default ProtectedRoute;