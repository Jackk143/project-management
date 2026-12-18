import "./env.js";

import { mailReady, reminders } from "./services/mail.js";
import app from "./app.js";
import connectDB from "./db/index.js";

const PORT = process.env.PORT || (process.env.NODE_ENV === "production" ? 5000 : 5081);

const startServer = async () => {
    console.log(mailReady() ? "Resend configured" : "Email disabled. Run npm run email:check for setup details.");
    await connectDB();

    setInterval(() => reminders().catch(() => console.warn("Deadline check failed")), 3600000).unref();
    app.listen(PORT, process.env.HOST || (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1"), () => {
        console.log(`Server running on port ${PORT}`);
    });
};

startServer();