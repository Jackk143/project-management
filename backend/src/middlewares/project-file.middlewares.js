import multer from "multer";

const MAX_FILE_SIZE = Number(process.env.MAX_FILE_SIZE_BYTES || 10 * 1024 * 1024);

const allowedMimeTypes = new Set([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/csv",
    "image/png",
    "image/jpeg"
]);

const allowedExtensions = new Set([
    ".pdf",
    ".docx",
    ".txt",
    ".csv",
    ".png",
    ".jpg",
    ".jpeg"
]);

// memoryStorage keeps the file as a Buffer in req.file.buffer instead of
// writing it to local disk — we upload that buffer straight to Cloudinary,
// so the file never touches this server's (ephemeral, on Render) filesystem.
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
    const extension = "." + (file.originalname.split(".").pop() || "").toLowerCase();
    const isAllowedType = allowedMimeTypes.has(file.mimetype);
    const isAllowedExtension = allowedExtensions.has(extension);

    if (!isAllowedType || !isAllowedExtension) {
        return cb(
            new Error("Unsupported file type. Allowed types: PDF, DOCX, TXT, CSV, PNG, JPG, JPEG")
        );
    }

    cb(null, true);
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE
    }
});

const uploadProjectFile = (req, res, next) => {
    upload.single("file")(req, res, (error) => {
        if (error) {
            let message = error.message || "File upload failed";

            if (error.code === "LIMIT_FILE_SIZE") {
                message = "File too large. Maximum file size is 10 MB.";
            }

            if (error.code === "LIMIT_UNEXPECTED_FILE") {
                message = "Unexpected file field.";
            }

            return res.status(400).json({
                success: false,
                message
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "No file uploaded"
            });
        }

        next();
    });
};

export {
    uploadProjectFile,
    MAX_FILE_SIZE
};
