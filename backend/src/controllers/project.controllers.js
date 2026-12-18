import {
    createProject as createProjectService,
    getUserProjects,
    getProjectById,
    updateProject as updateProjectService,
    deleteProject as deleteProjectService
} from "../services/project.service.js";


const createProject = async (req, res) => {
    try {
        const { name, description, startDate, endDate } = req.body;

        if (!name) {
            return res.status(400).json({
                success: false,
                message: "Project name is required"
            });
        }

        const project = await createProjectService({
            name,
            description,
            startDate,
            endDate,
            userId: req.user._id
        });

        return res.status(201).json({
            success: true,
            message: "Project created successfully",
            data: project
        });

    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};


const getProjects = async (req, res) => {
    try {
        const projects = await getUserProjects(
            req.user._id
        );

        return res.status(200).json({
            success: true,
            data: projects
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


const getProject = async (req, res) => {
    try {
        const { projectId } = req.params;

        const project = await getProjectById({
            projectId,
            userId: req.user._id
        });

        return res.status(200).json({
            success: true,
            data: project
        });

    } catch (error) {
        return res.status(404).json({
            success: false,
            message: error.message
        });
    }
};


const updateProject = async (req, res) => {
    try {
        const { projectId } = req.params;

        const project = await updateProjectService({
            ...req.body,
            projectId,
            userId: req.user._id
        });

        return res.status(200).json({
            success: true,
            message: "Project updated successfully",
            data: project
        });

    } catch (error) {
        if (error.name === "VersionError") {
            return res.status(409).json({ message: "Project changed. Reload before saving." });
        }
        return res.status(error.statusCode || 403).json({
            success: false,
            message: error.message
        });
    }
};


const deleteProject = async (req, res) => {
    try {
        const { projectId } = req.params;

        await deleteProjectService({
            projectId,
            userId: req.user._id
        });

        return res.status(200).json({
            success: true,
            message: "Project deleted successfully"
        });

    } catch (error) {
        return res.status(403).json({
            success: false,
            message: error.message
        });
    }
};


export {
    createProject,
    getProjects,
    getProject,
    updateProject,
    deleteProject
};