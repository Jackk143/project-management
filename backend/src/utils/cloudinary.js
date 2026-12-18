import { v2 as cloudinary } from "cloudinary";
import streamifier from "streamifier";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// Cloudinary's upload_stream expects a writable stream, but Multer (in
// memory mode) gives us a Buffer. streamifier bridges the two: it turns
// the buffer into a readable stream we can .pipe() into the upload.
const uploadBufferToCloudinary = (buffer, { folder, resourceType = "auto" }) => {
    const { cloud_name, api_key, api_secret } = cloudinary.config();
    if (!cloud_name || !api_key || !api_secret) {
        throw new Error("Uploads require Cloudinary configuration.");
    }
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            { folder, resource_type: resourceType },
            (error, result) => {
                if (error) return reject(error);
                resolve(result);
            }
        );

        streamifier.createReadStream(buffer).pipe(uploadStream);
    });
};

const deleteFromCloudinary = async (file) => {
    // Older uploads only recorded the delivery URL.
    const type = file.resourceType || file.url?.match(/\/(image|video|raw)\/upload\//)?.[1];
    if (!type) throw new Error("Unknown file resource type");
    const response = await cloudinary.uploader.destroy(file.storageKey, { resource_type: type });
    if (!["ok", "not found"].includes(response?.result)) {
        throw new Error("File cleanup failed. Retry deletion.");
    }
};

export { cloudinary, uploadBufferToCloudinary, deleteFromCloudinary };
