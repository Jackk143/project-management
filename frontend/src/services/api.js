import axios from "axios";

const api = axios.create({
    baseURL: import.meta.env?.VITE_API_URL || "/api",
    withCredentials: true
});

let pendingRefresh;
api.interceptors.response.use(undefined, async error => {
    const request = error.config;
    if (error.response?.status !== 401 || !request || request.retried ||
        ["/auth/login", "/auth/register", "/auth/refresh-token"].includes(request.url)) {
        throw error;
    }
    request.retried = true;
    try {
        pendingRefresh ??= api.post("/auth/refresh-token").finally(() => {
            pendingRefresh = undefined;
        });
        await pendingRefresh;
    } catch (failure) {
        if (failure.response?.status === 401) window.dispatchEvent(new Event("session-expired"));
        throw failure;
    }
    return api(request);
});

export default api;