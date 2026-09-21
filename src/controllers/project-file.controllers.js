import path from "node:path";

import {
    createProjectFile as createProjectFileService,
    getProjectFiles as getProjectFilesService,
    deleteProjectFile as deleteProjectFileService,
    getProjectFileDownload as getProjectFileDownloadService
} from "../services/project-file.service.js";

const createProjectFile = async (req, res) => {
    try {
        const { projectId } = req.params;

        const file = await createProjectFileService({
            projectId,
            userId: req.user._id,
            file: req.file
        });

        return res.status(201).json({
            success: true,
            message: "File uploaded successfully",
            data: file
        });
    } catch (error) {
        const statusCode = error.statusCode || 400;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

const getProjectFiles = async (req, res) => {
    try {
        const { projectId } = req.params;

        const files = await getProjectFilesService({
            projectId,
            userId: req.user._id
        });

        return res.status(200).json({
            success: true,
            data: files
        });
    } catch (error) {
        const statusCode = error.statusCode || 403;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

const deleteProjectFile = async (req, res) => {
    try {
        const { projectId, fileId } = req.params;

        await deleteProjectFileService({
            projectId,
            fileId,
            userId: req.user._id
        });

        return res.status(200).json({
            success: true,
            message: "File deleted successfully"
        });
    } catch (error) {
        const statusCode = error.statusCode || 403;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

const downloadProjectFile = async (req, res) => {
    try {
        const { projectId, fileId } = req.params;

        const { file, filePath } = await getProjectFileDownloadService({
            projectId,
            fileId,
            userId: req.user._id
        });

        const safeFileName = file.originalName || file.filename || "download";
        const encodedFileName = encodeURIComponent(safeFileName).replace(/%20/g, " ");

        res.setHeader("Content-Type", file.mimeType || "application/octet-stream");
        res.setHeader(
            "Content-Disposition",
            `inline; filename="${safeFileName}"; filename*=UTF-8''${encodedFileName}`
        );
        res.setHeader("Cache-Control", "no-store");

        return res.sendFile(filePath);
    } catch (error) {
        const statusCode = error.statusCode || 403;

        return res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

export {
    createProjectFile,
    getProjectFiles,
    deleteProjectFile,
    downloadProjectFile
};
