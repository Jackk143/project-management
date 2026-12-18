import mongoose from "mongoose";

const connectDB = async () => {
    try {
        const connection = await mongoose.connect(process.env.MONGODB_URI, {
            // Fail fast instead of hanging for ~30s (Mongoose's default)
            // when the connection string or network is wrong.
            serverSelectionTimeoutMS: 10000
        });

        console.log(
            `MongoDB connected: ${connection.connection.host}`
        );
    } catch (error) {
        console.error("MongoDB connection failed", error.code || error.name);
        process.exit(1);
    }
};

export default connectDB;