import "./env.js";
import { mailIssues, site } from "./services/mail.js";

const issues = mailIssues();
if (issues.length) {
    console.log("Email delivery disabled.");
    for (const issue of issues) console.log("-", issue);
    process.exitCode = 1;
} else {
    console.log("Email settings present. Link destination", site());
    console.log("Offline check only. No email sent or credentials verified.");
}
