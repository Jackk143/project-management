import api from "../services/api.js";
import { useEffect, useState } from "react";
import {
    loginUser,
    registerUser,
    getCurrentUser,
    logoutUser
} from "../services/auth.service.js";

import { AuthContext } from "./useAuth.js";

const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const restoreUser = async () => {
            try {
                const response = await getCurrentUser();
                setUser(response.data.user);
            } catch (error) {
                if (error.response?.status !== 401) {
                    console.error("Failed to restore authentication:", error);
                }

                setUser(null);
            } finally {
                setLoading(false);
            }
        };

        const clear = () => setUser(null);
        window.addEventListener("session-expired", clear);
        restoreUser();
        return () => window.removeEventListener("session-expired", clear);
    }, []);

    const login = async (credentials) => {
        setLoading(true);

        try {
            const response = await loginUser(credentials);
            setUser(response.data.user);
            return response;
        } finally {
            setLoading(false);
        }
    };

    const register = async (userData) => {
        setLoading(true);

        try {
            const response = await registerUser(userData);
            return response;
        } finally {
            setLoading(false);
        }
    };

    const logout = async () => {
        await logoutUser();
        setUser(null);
    };

    const updateProfile = async fields => {
        const { data } = await api.patch("/auth/me", fields);
        setUser(data.data.user);
    };

    const changePassword = async fields => {
        await api.patch("/auth/password", fields);
        setUser(null);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                login,
                register,
                logout, updateProfile, changePassword,
                isAuthenticated: !!user
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export { AuthProvider };
