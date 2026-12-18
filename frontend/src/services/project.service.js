import api from "./api.js";

const getUserProjects = async () => {
    const response = await api.get("/projects");
    return response.data;
};

const createProject = async (projectData) => {
    const response = await api.post("/projects", projectData);
    return response.data;
};

const getProjectById = async (projectId) => {
    const response = await api.get(`/projects/${projectId}`);
    return response.data;
};

export {
    getUserProjects,
    createProject,
    getProjectById
};
