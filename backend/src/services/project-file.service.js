import Task from "../models/task.models.js";
import path from "node:path";

import Project from "../models/project.models.js";
import ProjectFile from "../models/projectfile.models.js";
import ProjectMember from "../models/projectmember.models.js";

import { MAX_FILE_SIZE } from "../middlewares/project-file.middlewares.js";
import { uploadBufferToCloudinary, deleteFromCloudinary } from "../utils/cloudinary.js";

const ALLOWED_FILE_TYPES = new Set([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/csv",
    "image/png",
    "image/jpeg"
]);

const ALLOWED_EXTENSIONS = new Set([
    ".pdf",
    ".docx",
    ".txt",
    ".csv",
    ".png",
    ".jpg",
    ".jpeg"
]);

const serializeProjectFile = (file) => {
    if (!file) {
        return null;
    }

    const uploadedBy = file.uploadedBy
        ? {
            _id: file.uploadedBy._id || file.uploadedBy,
            name: file.uploadedBy.name,
            username: file.uploadedBy.username,
            email: file.uploadedBy.email
        }
        : null;

    return {
        id: file._id,
        task: file.task,
        originalName: file.originalName,
        mimeType: file.mimeType,
        size: file.size,
        url: file.url,
        uploadedBy,
        createdAt: file.createdAt
    };
};

const validateProjectFile = (file) => {
    if (!file) {
        throw new Error("File is required");
    }

    const extension = path.extname(file.originalname || "").toLowerCase();

    if (!ALLOWED_FILE_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(extension)) {
        throw new Error("Unsupported file type. Allowed types: PDF, DOCX, TXT, CSV, PNG, JPG, JPEG");
    }

    if (file.size > MAX_FILE_SIZE) {
        throw new Error("File exceeds the 10 MB size limit");
    }
};

const createProjectFile = async ({ projectId, userId, file, taskId }) => {
    const project = await Project.findById(projectId);

    if (!project) {
        throw new Error("Project not found");
    }

    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw new Error("Project not found or access denied");
    }

    if (!["OWNER", "ADMIN"].includes(membership.role)) {
        throw new Error("Only project owners and admins can upload files");
    }

    validateProjectFile(file);
    if (taskId && (typeof taskId !== "string" || !await Task.exists({ _id: taskId, project: projectId }))) {
        throw new Error("Task does not belong to this project");
    }

    // Upload straight from the in-memory buffer — the file never touches
    // this server's disk, so it survives redeploys/restarts on Render.
    const uploadResult = await uploadBufferToCloudinary(file.buffer, {
        folder: `project-camp/${projectId}`,
        resourceType: "auto"
    });

    const projectFile = await ProjectFile.create({
        task: taskId || undefined,
        project: projectId,
        uploadedBy: userId,
        originalName: file.originalname,
        filename: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        storageKey: uploadResult.public_id,
        resourceType: uploadResult.resource_type,
        url: uploadResult.secure_url
    }).catch(async error => {
        await deleteFromCloudinary({ storageKey: uploadResult.public_id, resourceType: uploadResult.resource_type });
        throw error;
    });

    const populatedFile = await ProjectFile.findById(projectFile._id).populate(
        "uploadedBy",
        "-password"
    );

    return serializeProjectFile(populatedFile);
};

const getProjectFiles = async ({ projectId, userId }) => {
    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw new Error("Project not found or access denied");
    }

    const files = await ProjectFile.find({ project: projectId })
        .populate("uploadedBy", "-password")
        .sort({ createdAt: -1 });

    return files.map((file) => serializeProjectFile(file));
};

const deleteProjectFile = async ({ projectId, fileId, userId }) => {
    const fileRecord = await ProjectFile.findOne({
        _id: fileId,
        project: projectId
    }).populate("uploadedBy", "-password");

    if (!fileRecord) {
        throw new Error("File not found");
    }

    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw new Error("Project not found or access denied");
    }

    const isOwnerOrAdmin = ["OWNER", "ADMIN"].includes(membership.role);
    const isUploader = fileRecord.uploadedBy?._id?.toString() === userId.toString();

    if (!isOwnerOrAdmin && !isUploader) {
        throw new Error("You do not have permission to delete this file");
    }

    await deleteFromCloudinary(fileRecord);
    await ProjectFile.deleteOne({ _id: fileRecord._id });

    return serializeProjectFile(fileRecord);
};

const getProjectFileDownload = async ({ projectId, fileId, userId }) => {
    const membership = await ProjectMember.findOne({
        project: projectId,
        user: userId
    });

    if (!membership) {
        throw Object.assign(new Error("You are not a member of this project"), { statusCode: 403 });
    }

    const fileRecord = await ProjectFile.findOne({
        _id: fileId,
        project: projectId
    });

    if (!fileRecord) {
        throw Object.assign(new Error("File not found"), { statusCode: 404 });
    }

    // No local file path anymore — the controller just redirects the
    // browser to Cloudinary's CDN URL instead of streaming bytes itself.
    return { file: fileRecord };
};

export {
    createProjectFile,
    getProjectFiles,
    deleteProjectFile,
    getProjectFileDownload
};
