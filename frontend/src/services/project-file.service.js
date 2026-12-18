import api from "./api.js";

const getProjectFiles = async (projectId) => {
    const response = await api.get(`/projects/${projectId}/files`);
    return response.data;
};

const uploadProjectFile = async (projectId, formData, onUploadProgress) => {
    const response = await api.post(`/projects/${projectId}/files`, formData, {
        onUploadProgress
    });

    return response.data;
};

const deleteProjectFile = async (projectId, fileId) => {
    const response = await api.delete(`/projects/${projectId}/files/${fileId}`);
    return response.data;
};

const downloadProjectFile = async (projectId, fileId) => {
    return api.get(`/projects/${projectId}/files/${fileId}/download`, {
        responseType: "blob"
    });
};

export {
    getProjectFiles,
    uploadProjectFile,
    deleteProjectFile,
    downloadProjectFile
};
