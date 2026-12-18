import api from "./api.js";

const getProjectTasks = async (projectId) => {
    const response = await api.get(`/projects/${projectId}/tasks`);
    return response.data;
};

const createTask = async (projectId, taskData) => {
    const response = await api.post(`/projects/${projectId}/tasks`, taskData);
    return response.data;
};

const updateTask = async (taskId, taskData) => {
    const response = await api.patch(`/${taskId}`, taskData);
    return response.data;
};

const deleteTask = async (taskId) => {
    const response = await api.delete(`/${taskId}`);
    return response.data;
};

export {
    getProjectTasks,
    createTask,
    updateTask,
    deleteTask
};
