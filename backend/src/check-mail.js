import "./env.js";
import { gmailTransport, mailIssues, site, provider } from "./services/mail.js";

const issues = mailIssues();
if (issues.length) {
    console.log("Email delivery disabled.");
    for (const issue of issues) console.log("-", issue);
    process.exitCode = 1;
} else {
    console.log("Email settings present. Link destination", site());
    if (provider() === "gmail") {
        try {
            await gmailTransport().verify();
            console.log("Gmail SMTP authentication succeeded. No message sent.");
        } catch (error) {
            console.error("Gmail SMTP verification failed", error.code || "connection error");
            process.exitCode = 1;
        }
    } else console.log("Resend configuration present. Offline check only.");
}
