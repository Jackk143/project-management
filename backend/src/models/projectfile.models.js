import mongoose from "mongoose";

const projectFileSchema = new mongoose.Schema(
    {
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            required: true,
            index: true
        },

        task: { type: mongoose.Schema.Types.ObjectId, ref: "Task", index: true },
        uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        originalName: {
            type: String,
            required: true,
            trim: true
        },

        filename: {
            type: String,
            required: true,
            trim: true
        },

        mimeType: {
            type: String,
            required: true,
            trim: true
        },

        size: {
            type: Number,
            required: true,
            min: 0
        },

        // Cloudinary's public_id — used to delete the file later.
        resourceType: { type: String, enum: ["image", "raw", "video"] },
        storageKey: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        // The actual CDN URL Cloudinary serves the file from.
        url: {
            type: String,
            required: true,
            trim: true
        }
    },
    {
        timestamps: true
    }
);

projectFileSchema.index({ project: 1, createdAt: -1 });

const ProjectFile = mongoose.model("ProjectFile", projectFileSchema);

export default ProjectFile;
