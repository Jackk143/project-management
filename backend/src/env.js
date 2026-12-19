import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("../.env", import.meta.url));
dotenv.config({ path, quiet: true });

if (!process.env.FRONTEND_URL?.trim() && process.env.RENDER_EXTERNAL_URL) {
    process.env.FRONTEND_URL = new URL(process.env.RENDER_EXTERNAL_URL).origin;
}

// An empty inherited variable should not hide a configured local value.
const local = dotenv.config({ path, processEnv: {}, quiet: true }).parsed || {};
for (const key of ["MAIL_PROVIDER", "GMAIL_USER", "GMAIL_APP_PASSWORD", "RESEND_API_KEY", "MAIL_FROM", "FRONTEND_URL"]) {
    if (!process.env[key]?.trim() && local[key]) process.env[key] = local[key];
}
