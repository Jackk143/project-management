import { useLoad } from "../../services/useLoad.js";
import { useRef, useState } from "react";

import Button from "../ui/Button.jsx";
import Card from "../ui/Card.jsx";
import Loading from "../ui/Loading.jsx";

import {
    deleteProjectFile,
    downloadProjectFile,
    getProjectFiles,
    uploadProjectFile
} from "../../services/project-file.service.js";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/csv",
    "image/png",
    "image/jpeg"
];
const ACCEPTED_EXTENSIONS = [
    ".pdf",
    ".docx",
    ".txt",
    ".csv",
    ".png",
    ".jpg",
    ".jpeg"
];

const formatBytes = (bytes) => {
    if (!bytes && bytes !== 0) {
        return "0 B";
    }

    const units = ["B", "KB", "MB", "GB"];
    let value = Number(bytes);
    let index = 0;

    while (value >= 1024 && index < units.length - 1) {
        value = value / 1024;
        index += 1;
    }

    return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
};

const formatDate = (value) => {
    if (!value) {
        return "No date";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "No date";
    }

    return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    }).format(date);
};

const getFileTypeLabel = (file) => {
    const mimeType = file?.mimeType || file?.mimetype || "";
    const extension = (file?.originalName || file?.originalname || "").split(".").pop()?.toLowerCase();

    if (mimeType.includes("pdf") || extension === "pdf") {
        return "PDF";
    }

    if (mimeType.includes("word") || extension === "docx") {
        return "DOCX";
    }

    if (mimeType.includes("csv") || extension === "csv") {
        return "CSV";
    }

    if (mimeType.includes("png") || extension === "png") {
        return "PNG";
    }

    if (mimeType.includes("jpeg") || extension === "jpeg" || extension === "jpg") {
        return "JPG";
    }

    if (mimeType.includes("text") || extension === "txt") {
        return "TXT";
    }

    return extension ? extension.toUpperCase() : "FILE";
};

const getFileIcon = (file) => {
    const type = getFileTypeLabel(file);

    if (type === "PDF") {
        return "PDF";
    }

    if (type === "DOCX") {
        return "DOC";
    }

    if (type === "TXT") {
        return "TXT";
    }

    if (type === "CSV") {
        return "CSV";
    }

    if (type === "PNG" || type === "JPG") {
        return "IMG";
    }

    return "FILE";
};

const getFileTypeClass = (file) => {
    const type = getFileTypeLabel(file);

    if (type === "PDF") {
        return "project-file-icon pdf";
    }

    if (type === "DOCX") {
        return "project-file-icon docx";
    }

    if (type === "TXT") {
        return "project-file-icon txt";
    }

    if (type === "CSV") {
        return "project-file-icon csv";
    }

    if (type === "PNG" || type === "JPG") {
        return "project-file-icon image";
    }

    return "project-file-icon generic";
};

const getFileValidationError = (file) => {
    if (!file) {
        return "Please select a file to upload.";
    }

    const extension = file.name?.split(".").pop()?.toLowerCase();
    const mimeType = file.type || "";
    const isAllowedType = ACCEPTED_TYPES.includes(mimeType);
    const isAllowedExtension = ACCEPTED_EXTENSIONS.includes(`.${extension}`);

    if (!isAllowedType && !isAllowedExtension) {
        return "Unsupported file type. Allowed types: PDF, DOCX, TXT, CSV, PNG, JPG, JPEG.";
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
        return "File exceeds the 10 MB upload limit.";
    }

    return "";
};

const ProjectFilesSection = ({ projectId, currentUserRole, currentUserId }) => {
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [uploadOpen, setUploadOpen] = useState(false);
    const [selectedFile, setSelectedFile] = useState(null);
    const [uploadError, setUploadError] = useState("");
    const [uploadSuccess, setUploadSuccess] = useState("");
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [downloadingFileId, setDownloadingFileId] = useState(null);
    const fileInputRef = useRef(null);

    const canManageFiles = ["OWNER", "ADMIN"].includes(currentUserRole);

    const loadFiles = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await getProjectFiles(projectId);
            const fileList = Array.isArray(response?.data) ? response.data : [];
            setFiles(fileList);
        } catch (fetchError) {
            console.error("Failed to load project files:", fetchError);
            setError(fetchError.response?.data?.message || "Failed to load project files.");
            setFiles([]);
        } finally {
            setLoading(false);
        }
    };

    useLoad(() => {
        if (!projectId) {
            setFiles([]);
            setLoading(false);
            return;
        }

        loadFiles();
    }, projectId);

    const resetUploadForm = () => {
        setSelectedFile(null);
        setUploadError("");
        setUploadSuccess("");
        setUploadProgress(0);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleOpenUpload = () => {
        resetUploadForm();
        setUploadOpen(true);
    };

    const handleCloseUpload = () => {
        resetUploadForm();
        setUploadOpen(false);
    };

    const handleFileSelection = (event) => {
        const file = event.target.files?.[0] || null;

        if (!file) {
            setSelectedFile(null);
            return;
        }

        const validationError = getFileValidationError(file);

        if (validationError) {
            setSelectedFile(null);
            setUploadError(validationError);
            return;
        }

        setSelectedFile(file);
        setUploadError("");
        setUploadSuccess("");
    };

    const handleUploadFile = async () => {
        if (!selectedFile) {
            setUploadError("Please select a file first.");
            return;
        }

        const validationError = getFileValidationError(selectedFile);

        if (validationError) {
            setUploadError(validationError);
            return;
        }

        try {
            setIsUploading(true);
            setUploadError("");
            setUploadSuccess("");

            const formData = new FormData();
            formData.append("file", selectedFile);

            await uploadProjectFile(projectId, formData, (progressEvent) => {
                if (!progressEvent.total) {
                    return;
                }

                const percentComplete = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                setUploadProgress(percentComplete);
            });

            setUploadSuccess("File uploaded successfully.");
            resetUploadForm();
            setUploadOpen(false);
            await loadFiles();
        } catch (uploadErrorObject) {
            console.error("Failed to upload file:", uploadErrorObject);
            setUploadError(uploadErrorObject.response?.data?.message || "Failed to upload file.");
        } finally {
            setIsUploading(false);
            setUploadProgress(0);
        }
    };

    const handleDownloadFile = async (file) => {
        const fileId = file.id || file._id;
        const originalName = file.originalName || file.filename || "download";

        if (!fileId) {
            setError("Unable to download this file.");
            return;
        }

        try {
            setDownloadingFileId(fileId);
            setError("");

            const response = await downloadProjectFile(projectId, fileId);
            const blob = new Blob([response.data], { type: response.headers?.["content-type"] || file.mimeType || "application/octet-stream" });
            const url = URL.createObjectURL(blob);
            const canOpenInline = /^(application\/pdf|image\/(png|jpeg|jpg|gif|webp)|text\/|application\/vnd\.openxmlformats-officedocument|application\/csv)/i.test(response.headers?.["content-type"] || file.mimeType || "");

            if (canOpenInline) {
                const newWindow = window.open(url, "_blank", "noopener,noreferrer");
                if (!newWindow) {
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = originalName;
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                }
            } else {
                const link = document.createElement("a");
                link.href = url;
                link.download = originalName;
                document.body.appendChild(link);
                link.click();
                link.remove();
            }

            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (downloadError) {
            console.error("Failed to download file:", downloadError);
            setError(downloadError.response?.data?.message || "Failed to download file.");
        } finally {
            setDownloadingFileId(null);
        }
    };

    const handleDeleteRequest = (file) => {
        setDeleteTarget(file);
    };

    const handleDeleteFile = async () => {
        if (!deleteTarget) {
            return;
        }

        try {
            setDeleteLoading(true);
            setError("");

            const targetId = deleteTarget.id || deleteTarget._id;
            await deleteProjectFile(projectId, targetId);
            setDeleteTarget(null);
            await loadFiles();
        } catch (deleteError) {
            console.error("Failed to delete file:", deleteError);
            setError(deleteError.response?.data?.message || "Failed to delete file.");
        } finally {
            setDeleteLoading(false);
        }
    };

    const showDeleteAction = (file) => {
        if (!file) {
            return false;
        }

        const uploaderId = file.uploadedBy?._id || file.uploadedBy?.id || file.uploadedBy;
        return canManageFiles || uploaderId === currentUserId;
    };

    return (
        <Card className="project-files-card">
            <div className="project-files-header">
                <div>
                    <p className="eyebrow small-eyebrow">Documents</p>
                    <h3>Files</h3>
                </div>

                {canManageFiles && (
                    <Button type="button" variant="secondary" onClick={handleOpenUpload}>
                        Upload File
                    </Button>
                )}
            </div>

            {error && (
                <div className="project-form-error project-files-error" role="alert">
                    {error}
                </div>
            )}

            {loading ? (
                <Loading text="Loading files..." />
            ) : files.length === 0 ? (
                <div className="project-empty-state project-files-empty-state">
                    <h3>No project files yet</h3>
                    <p>Add files to keep project documents, notes, and assets together.</p>
                    {canManageFiles && (
                        <Button type="button" onClick={handleOpenUpload}>Upload File</Button>
                    )}
                </div>
            ) : (
                <div className="project-file-list">
                    {files.map((file) => {
                        const fileId = file.id || file._id;
                        const uploaderName = file.uploadedBy?.name || file.uploadedBy?.username || "Unknown user";
                        const typeLabel = getFileTypeLabel(file);

                        return (
                            <div key={fileId} className="project-file-row">
                                <div className="project-file-main">
                                    <span className={getFileTypeClass(file)}>{getFileIcon(file)}</span>

                                    <div className="project-file-copy">
                                        <div className="project-file-name-row">
                                            <strong>{file.originalName || "Project file"}</strong>
                                            <span className="project-file-type">{typeLabel}</span>
                                        </div>

                                        <div className="project-file-meta-row">
                                            <span>{formatBytes(file.size)}</span>
                                            <span>Uploaded by {uploaderName}</span>
                                            <span>{formatDate(file.createdAt)}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="project-file-actions">
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={() => handleDownloadFile(file)}
                                        disabled={downloadingFileId === fileId}
                                    >
                                        {downloadingFileId === fileId ? "Opening..." : "Open / Download"}
                                    </Button>

                                    {showDeleteAction(file) && (
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            onClick={() => handleDeleteRequest(file)}
                                            disabled={deleteLoading}
                                        >
                                            {deleteLoading && deleteTarget?.id === fileId ? "Deleting..." : "Delete"}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {uploadOpen && (
                <div className="project-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="project-modal project-files-upload-modal">
                        <div className="project-modal-header">
                            <div>
                                <p className="eyebrow small-eyebrow">Upload</p>
                                <h3>Upload File</h3>
                            </div>
                            <button type="button" className="project-modal-close" onClick={handleCloseUpload} aria-label="Close upload dialog">
                                ×
                            </button>
                        </div>

                        <div className="project-upload-dropzone" onClick={() => fileInputRef.current?.click()}>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".pdf,.docx,.txt,.csv,.png,.jpg,.jpeg"
                                onChange={handleFileSelection}
                                hidden
                            />

                            <div className="project-upload-dropzone-icon">↑</div>
                            <strong>Choose a file or drag it here</strong>
                            <span>PDF, DOCX, TXT, CSV, PNG, JPG, JPEG • Max 10 MB</span>
                        </div>

                        {selectedFile && (
                            <div className="project-upload-file-summary">
                                <div>
                                    <span className="project-meta-label">Selected file</span>
                                    <strong>{selectedFile.name}</strong>
                                </div>
                                <div>
                                    <span className="project-meta-label">Size</span>
                                    <strong>{formatBytes(selectedFile.size)}</strong>
                                </div>
                            </div>
                        )}

                        {uploadError && (
                            <div className="project-form-error" role="alert">
                                {uploadError}
                            </div>
                        )}

                        {uploadSuccess && (
                            <div className="project-upload-success" role="status">
                                {uploadSuccess}
                            </div>
                        )}

                        {isUploading && (
                            <div className="project-upload-progress">
                                <div className="project-upload-progress-bar" style={{ width: `${uploadProgress}%` }} />
                                <span>{uploadProgress}%</span>
                            </div>
                        )}

                        <div className="project-modal-actions">
                            <Button type="button" variant="secondary" onClick={handleCloseUpload} disabled={isUploading}>
                                Cancel
                            </Button>
                            <Button type="button" onClick={handleUploadFile} disabled={!selectedFile || isUploading}>
                                {isUploading ? "Uploading..." : "Upload"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {deleteTarget && (
                <div className="project-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="project-modal project-delete-modal">
                        <div className="project-modal-header">
                            <div>
                                <p className="eyebrow small-eyebrow">Delete file</p>
                                <h3>Remove this file?</h3>
                            </div>
                            <button type="button" className="project-modal-close" onClick={() => setDeleteTarget(null)} aria-label="Close delete dialog">
                                ×
                            </button>
                        </div>

                        <p className="project-delete-copy">
                            This will permanently remove <strong>{deleteTarget.originalName || "this file"}</strong> from this project.
                        </p>

                        <div className="project-modal-actions">
                            <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleteLoading}>
                                Cancel
                            </Button>
                            <Button type="button" variant="danger" onClick={handleDeleteFile} disabled={deleteLoading}>
                                {deleteLoading ? "Deleting..." : "Delete file"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </Card>
    );
};

export default ProjectFilesSection;
