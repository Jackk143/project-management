import api from "./api.js";

const getProjectMembers = async (projectId) => {
    const response = await api.get(`/projects/${projectId}/members`);
    return response.data;
};

const addMember = async (projectId, memberData) => {
    const response = await api.post(`/projects/${projectId}/members`, memberData);
    return response.data;
};

const updateMemberRole = async (projectId, userId, roleData) => {
    const response = await api.patch(`/projects/${projectId}/members/${userId}`, roleData);
    return response.data;
};

const removeMember = async (projectId, userId) => {
    const response = await api.delete(`/projects/${projectId}/members/${userId}`);
    return response.data;
};

export {
    getProjectMembers,
    addMember,
    updateMemberRole,
    removeMember
};
