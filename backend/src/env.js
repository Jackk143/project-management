import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("../.env", import.meta.url));
dotenv.config({ path, quiet: true });

// An empty inherited variable should not hide a configured local value.
const local = dotenv.config({ path, processEnv: {}, quiet: true }).parsed || {};
for (const key of ["RESEND_API_KEY", "MAIL_FROM", "FRONTEND_URL"]) {
    if (!process.env[key]?.trim() && local[key]) process.env[key] = local[key];
}
