import { useEffect, useMemo, useState } from "react";

import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Loading from "../components/ui/Loading.jsx";

import { getUserProjects } from "../services/project.service.js";
import { createTask } from "../services/task.service.js";
import { sendAgentChat } from "../services/agent.service.js";

const extractAgentText = (payload) => {
    const value = payload?.data ?? payload;

    if (typeof value === "string" && value.trim()) {
        return value.trim();
    }

    if (Array.isArray(value)) {
        for (const item of value) {
            const nested = extractAgentText(item);
            if (nested) {
                return nested;
            }
        }

        return "";
    }

    if (value && typeof value === "object") {
        const preferredKeys = [
            "response",
            "answer",
            "message",
            "text",
            "content",
            "output",
            "reply",
            "result"
        ];

        for (const key of preferredKeys) {
            const nested = value[key];

            if (typeof nested === "string" && nested.trim()) {
                return nested.trim();
            }

            if (nested && typeof nested === "object") {
                const extracted = extractAgentText(nested);
                if (extracted) {
                    return extracted;
                }
            }
        }

        for (const [key, nested] of Object.entries(value)) {
            if (["success", "projectId", "status"].includes(key)) {
                continue;
            }

            if (typeof nested === "string" && nested.trim()) {
                return nested.trim();
            }

            if (nested && typeof nested === "object") {
                const extracted = extractAgentText(nested);
                if (extracted) {
                    return extracted;
                }
            }
        }
    }

    return "";
};

const getFriendlyError = (error) => {
    if (!error) {
        return "AI service is temporarily unavailable. Please try again later.";
    }

    if (error.response?.status === 401) {
        return "Your session has expired. Please log in again.";
    }

    if (error.response?.status === 403) {
        return "You do not have access to this project.";
    }

    if (error.response?.status === 404) {
        return "This project could not be found.";
    }

    if (error.response?.status === 503) {
        return "AI service is temporarily unavailable. Please try again later.";
    }

    if (error.code === "ECONNABORTED") {
        return "The AI request timed out. Please try again later.";
    }

    if (error.message === "Network Error") {
        return "Unable to reach the AI service. Please try again later.";
    }

    return error.response?.data?.message || "AI service is temporarily unavailable. Please try again later.";
};

const AIAssistant = () => {
    const [projects, setProjects] = useState([]);
    const [selectedProjectId, setSelectedProjectId] = useState("");
    const [messages, setMessages] = useState([
        {
            id: "welcome",
            role: "assistant",
            text: "How can I help with this project?"
        }
    ]);
    const [input, setInput] = useState("");
    const [loadingProjects, setLoadingProjects] = useState(true);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const fetchProjects = async () => {
            try {
                setLoadingProjects(true);
                setError("");

                const response = await getUserProjects();
                const projectList = Array.isArray(response?.data) ? response.data : [];
                const mappedProjects = projectList.map(({ project, role }) => ({
                    id: project?._id,
                    name: project?.name || "Untitled project",
                    role
                }));

                setProjects(mappedProjects);

                if (mappedProjects.length > 0) {
                    setSelectedProjectId((currentProject) => {
                        if (currentProject && mappedProjects.some((project) => project.id === currentProject)) {
                            return currentProject;
                        }

                        return mappedProjects[0].id;
                    });
                } else {
                    setSelectedProjectId("");
                }
            } catch (projectError) {
                console.error("Failed to load projects for AI:", projectError);
                setProjects([]);
                setSelectedProjectId("");
                setError(getFriendlyError(projectError));
            } finally {
                setLoadingProjects(false);
            }
        };

        fetchProjects();
    }, []);

    const selectProject = id => {
        setSelectedProjectId(id);
        setMessages([{ id: "welcome", role: "assistant", text: "How can I help with this project?" }]);
        setInput("");
        setError("");
    };

    const selectedProjectName = useMemo(() => {
        return projects.find((project) => project.id === selectedProjectId)?.name || "";
    }, [projects, selectedProjectId]);

    const handleSend = async () => {
        const trimmedMessage = input.trim();

        if (!selectedProjectId) {
            setError("Please select a project before sending a message.");
            return;
        }

        if (!trimmedMessage) {
            setError("Please enter a message before sending.");
            return;
        }

        if (sending) {
            return;
        }

        const userMessage = {
            id: Date.now().toString(),
            role: "user",
            text: trimmedMessage
        };

        setMessages((currentMessages) => [...currentMessages, userMessage]);
        setInput("");
        setError("");
        setSending(true);

        try {
            const response = await sendAgentChat({
                message: trimmedMessage,
                projectId: selectedProjectId
            });

            const assistantReply = extractAgentText(response) || "I couldn’t generate a response for that request.";

            setMessages((currentMessages) => [
                ...currentMessages,
                {
                    id: `assistant-${Date.now()}`,
                    role: "assistant",
                    draft: response.data?.mode === "draft" ? response.data.title : null,
                    text: assistantReply
                }
            ]);
        } catch (chatError) {
            const friendly = getFriendlyError(chatError);
            setError(friendly);
            setMessages((currentMessages) => [
                ...currentMessages,
                {
                    id: `assistant-error-${Date.now()}`,
                    role: "assistant",
                    text: friendly,
                    isError: true
                }
            ]);
        } finally {
            setSending(false);
        }
    };

    const handleKeyDown = (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="page-shell ai-page-shell">
            <div className="page-header ai-header">
                <div>
                    <p className="eyebrow">AI</p>
                    <h1>AI Assistant</h1>
                </div>

                <div className="ai-project-picker">
                    <label htmlFor="ai-project-select">Project</label>
                    <select
                        id="ai-project-select"
                        value={selectedProjectId}
                        onChange={(event) => selectProject(event.target.value)}
                        disabled={sending || loadingProjects || projects.length === 0}
                    >
                        {projects.length === 0 ? (
                            <option value="">No projects available</option>
                        ) : (
                            projects.map((project) => (
                                <option key={project.id} value={project.id}>
                                    {project.name}
                                </option>
                            ))
                        )}
                    </select>
                </div>
            </div>

            {loadingProjects ? (
                <Card>
                    <Loading text="Loading projects..." />
                </Card>
            ) : projects.length === 0 ? (
                <Card className="ai-empty-card">
                    <div className="ai-empty-state">
                        <h3>No projects available</h3>
                        <p>Create a project first to start using the AI assistant.</p>
                    </div>
                </Card>
            ) : (
                <Card className="ai-chat-card">
                    <div className="ai-chat-header">
                        <strong>{selectedProjectName}</strong>
                    </div>

                    <div className="ai-chat-messages">
                        {messages.map((message) => (
                            <div
                                key={message.id}
                                className={`ai-message-row ${message.role === "user" ? "user" : "assistant"}`}
                            >
                                <div
                                    className={`ai-bubble ${message.role === "user" ? "user-bubble" : "assistant-bubble"} ${message.isError ? "error-bubble" : ""}`}
                                >
                                    {message.text}
                                    {message.draft && projects.find(p => p.id === selectedProjectId)?.role !== "VIEWER" &&
                                        <Button disabled={sending} onClick={async () => {
                                            setSending(true);
                                            try {
                                                await createTask(selectedProjectId, { title: message.draft });
                                                setMessages(rows => rows.map(row => row.id === message.id
                                                    ? { ...row, draft: null, text: "Created task: " + message.draft } : row));
                                            } catch (err) { setError(getFriendlyError(err)); }
                                            finally { setSending(false); }
                                        }}>Confirm task</Button>}
                                </div>
                            </div>
                        ))}

                        {sending && (
                            <div className="ai-message-row assistant">
                                <div className="ai-bubble assistant-bubble ai-loading-bubble">
                                    <Loading text="Thinking..." />
                                </div>
                            </div>
                        )}
                    </div>

                    {error && (
                        <div className="ai-error" role="alert">
                            {error}
                        </div>
                    )}

                    {messages.length === 1 && <div className="work-row ai-prompts">
                        {["Summarize progress", "Show overdue tasks", "Create task: "].map(prompt =>
                            <button key={prompt} onClick={() => {
                                setInput(prompt);
                                document.querySelector(".ai-composer textarea")?.focus();
                            }}>{prompt.startsWith("Create") ? "Draft a task" : prompt}</button>)}
                    </div>}
                    <div className="ai-composer">
                        <textarea
                            rows={3}
                            value={input}
                            onChange={(event) => setInput(event.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Try overdue tasks or create task: Review the design"
                            disabled={!selectedProjectId || sending}
                        />

                        <Button type="button" onClick={handleSend} disabled={!selectedProjectId || sending || !input.trim()}>
                            Send
                        </Button>
                    </div>
                </Card>
            )}
        </div>
    );
};

export default AIAssistant;
