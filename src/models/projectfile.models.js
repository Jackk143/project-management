import mongoose from "mongoose";

const projectFileSchema = new mongoose.Schema(
    {
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            required: true,
            index: true
        },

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

        storageKey: {
            type: String,
            required: true,
            unique: true,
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
