import {
    createTask as createTaskService,
    getProjectTasks,
    getTaskById,
    updateTask as updateTaskService,
    deleteTask as deleteTaskService
} from "../services/task.service.js";


const createTask = async (req, res) => {
    try {
        const { projectId } = req.params;

        const {
            title,
            description,
            assignedTo,
            priority,
            dueDate
        } = req.body;

        if (!title) {
            return res.status(400).json({
                success: false,
                message: "Task title is required"
            });
        }

        const task = await createTaskService({
            projectId,
            userId: req.user._id,
            title,
            description,
            assignedTo,
            priority,
            dueDate
        });

        return res.status(201).json({
            success: true,
            message: "Task created successfully",
            data: task
        });

    } catch (error) {
        return res.status(403).json({
            success: false,
            message: error.message
        });
    }
};


const getTasks = async (req, res) => {
    try {
        const { projectId } = req.params;

        const tasks = await getProjectTasks({
            projectId,
            userId: req.user._id
        });

        return res.status(200).json({
            success: true,
            data: tasks
        });

    } catch (error) {
        return res.status(403).json({
            success: false,
            message: error.message
        });
    }
};


const getTask = async (req, res) => {
    try {
        const { taskId } = req.params;

        const task = await getTaskById({
            taskId,
            userId: req.user._id
        });

        return res.status(200).json({
            success: true,
            data: task
        });

    } catch (error) {
        return res.status(404).json({
            success: false,
            message: error.message
        });
    }
};


const updateTask = async (req, res) => {
    try {
        const { taskId } = req.params;

        const task = await updateTaskService({
            taskId,
            userId: req.user._id,
            ...req.body
        });

        return res.status(200).json({
            success: true,
            message: "Task updated successfully",
            data: task
        });

    } catch (error) {
        return res.status(403).json({
            success: false,
            message: error.message
        });
    }
};


const deleteTask = async (req, res) => {
    try {
        const { taskId } = req.params;

        await deleteTaskService({
            taskId,
            userId: req.user._id
        });

        return res.status(200).json({
            success: true,
            message: "Task deleted successfully"
        });

    } catch (error) {
        return res.status(403).json({
            success: false,
            message: error.message
        });
    }
};


export {
    createTask,
    getTasks,
    getTask,
    updateTask,
    deleteTask
};