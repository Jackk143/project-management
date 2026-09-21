import fs from "node:fs";
import path from "node:path";

import Project from "../models/project.models.js";
import ProjectFile from "../models/projectfile.models.js";
import ProjectMember from "../models/projectmember.models.js";

import { STORAGE_DIR, MAX_FILE_SIZE } from "../middlewares/project-file.middlewares.js";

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
        originalName: file.originalName,
        mimeType: file.mimeType,
        size: file.size,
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

const createProjectFile = async ({ projectId, userId, file }) => {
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

    try {
        const projectFile = await ProjectFile.create({
            project: projectId,
            uploadedBy: userId,
            originalName: file.originalname,
            filename: file.filename,
            mimeType: file.mimetype,
            size: file.size,
            storageKey: file.filename
        });

        const populatedFile = await ProjectFile.findById(projectFile._id).populate(
            "uploadedBy",
            "-password"
        );

        return serializeProjectFile(populatedFile);
    } catch (error) {
        if (file && file.path && fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
        }

        throw error;
    }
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

    const filePath = path.join(STORAGE_DIR, fileRecord.storageKey);

    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }

    await ProjectFile.deleteOne({ _id: fileRecord._id });

    return serializeProjectFile(fileRecord);
};

const resolveProjectFilePath = (storageKey) => {
    const storageRoot = path.resolve(STORAGE_DIR);
    const candidatePath = path.resolve(storageRoot, storageKey);
    const relativePath = path.relative(storageRoot, candidatePath);

    if (
        relativePath.startsWith("..") ||
        path.isAbsolute(relativePath) ||
        candidatePath !== storageRoot && !candidatePath.startsWith(`${storageRoot}${path.sep}`)
    ) {
        throw Object.assign(new Error("Invalid file path"), { statusCode: 400 });
    }

    return candidatePath;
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

    const filePath = resolveProjectFilePath(fileRecord.storageKey);

    if (!fs.existsSync(filePath)) {
        throw Object.assign(new Error("File not found"), { statusCode: 404 });
    }

    return {
        file: fileRecord,
        filePath
    };
};

export {
    createProjectFile,
    getProjectFiles,
    deleteProjectFile,
    getProjectFileDownload
};
