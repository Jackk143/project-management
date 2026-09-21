import axios from "axios";

const agentService = async ({ message, projectId, token }) => {
    try {
        const response = await axios.post(
            `${process.env.AI_SERVICE_URL}/agent/chat`,
            {
                message,
                projectId
            },
            {
                headers: {
                    Authorization: `Bearer ${token}`
                },
                timeout: Number(process.env.AI_SERVICE_TIMEOUT) || 5000
            }
        );

        return response.data;
    } catch (error) {
        if (error.code === "ECONNABORTED") {
            const err = new Error("AI service request timed out");
            err.statusCode = 503;
            throw err;
        }

        if (error.response) {
            const err = new Error(
                error.response.data?.message ||
                "AI service returned an error"
            );

            err.statusCode = error.response.status || 503;
            throw err;
        }

        const err = new Error("AI service is unavailable");
        err.statusCode = 503;
        throw err;
    }
};

export { agentService };