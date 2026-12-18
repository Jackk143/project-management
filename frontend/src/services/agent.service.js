import api from "./api.js";

const sendAgentChat = async ({ message, projectId }) => {
    const response = await api.post("/agent/chat", {
        message,
        projectId
    });

    return response.data;
};

export {
    sendAgentChat
};
