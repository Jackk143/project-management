import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        description: {
            type: String,
            trim: true,
            maxlength: 1000
        },

        // Calendar dates have no time zone. Preserve the exact day selected.
        startDate: { type: String, default: null },
        endDate: { type: String, default: null },

        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        status: {
            type: String,
            enum: ["ACTIVE", "ARCHIVED"],
            default: "ACTIVE"
        }
    },
    {
        timestamps: true,
        optimisticConcurrency: true
    }
);

const Project = mongoose.model("Project", projectSchema);

export default Project;