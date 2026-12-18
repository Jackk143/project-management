# ProjectFlow

See [ROADMAP.md](ROADMAP.md) for the phase checklist. The active React app lives in frontend, the API in backend.

## Local development

Use Node 24, npm and a MongoDB replica set such as Atlas. Invitations and ownership transitions require transactions. Run these commands in the project root.

```
npm ci
npm run setup
```

On a fresh installation copy backend/.env.example to backend/.env. Retain existing settings on upgrades. Set MONGODB_URI and independent random JWT_SECRET and REFRESH_TOKEN_SECRET values. Start `npm run backend` and `npm run dev` in separate terminals. Open http://localhost:5173. Use FRONTEND_URL for trusted browser origins separated by commas, with the canonical email link origin first. The Vite proxy targets localhost port 5081 for development. Override API_PROXY_TARGET in the shell or VITE_API_URL at build time.

## Walkthrough

1. Register, sign in and open Settings to edit your profile. Password changes and logout revoke the account's sessions.
2. Create a project with optional dates. Use Manage project to edit or archive it. Search and select Archived on Projects.
3. Invite an existing account by email or username. Recipients respond in Inbox. Owners and admins can cancel pending invitations. Transfer ownership before leaving an owned project.
4. Open Tasks and switch between Table and Board. Drag a task or use its status selector. Expand Checklist & comments for subtasks, files and mentions.
5. Inbox shows the latest 100 project events, refreshed every 30 seconds. Dashboard shows open workloads, personal tasks and overdue counts. Dates use calendar days in UTC.

## Email setup

Fill in the two blank entries in backend/.env. Keep the file private.

- RESEND_API_KEY holds the sending key.
- MAIL_FROM holds a verified sender, for example `ProjectFlow <notifications@yourdomain.com>`.

Run `npm run email:check` from the root to validate the local settings without sending mail. Restart the backend after editing .env. In Settings, request verification for your own account to test actual delivery. Before inviting people outside your computer, change the first FRONTEND_URL origin to your publicly reachable HTTPS site and restart the backend. Localhost links only work on the host computer.

## Optional providers

- Set RESEND_API_KEY and MAIL_FROM for a verified sender. Verification starts in Settings. Recovery and verification links expire after 30 minutes. Verified recipients can receive invitation emails. An hourly check sends a reminder for open tasks due within the next 24 hours. Run one scheduler instance.
- Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET for profile photos, project files and attachments. Owners and admins can upload project files. Task deletion keeps attachments in project files. Project deletion removes remote files before database records. If cleanup fails, correct storage access and retry. Uploaded URLs use public Cloudinary delivery. Do not use for confidential files without switching to authenticated delivery.
- Set AI_CHAT_ENDPOINT to a trusted chat-completions endpoint, AI_MODEL and AI_API_KEY, or use AI_SERVICE_URL with a service accepting POST /agent/chat. Only the provider key is sent as bearer authentication. The assistant sends the question and up to 100 current project task summaries. Without a provider, progress summaries, overdue lists and explicit task drafts still work. Try "Create task: Review release". Confirm the draft to save it.

## Verification and delivery

- `npm run lint`, `npm test` and `npm run build` check the app and build frontend/dist.
- `npm run e2e` uses installed Chrome, a disposable replica and simulated email, storage and AI. Its first run downloads a MongoDB binary. No Atlas URI is required.
- The root CI workflow runs these checks. Use the root as the repository for full-stack CI.
- Build a single container with `docker build -t projectflow .`. Pass production settings at runtime with `docker run --env-file backend/.env -e PORT=5000 -p 5000:5000 projectflow`. Put the service behind HTTPS, set FRONTEND_URL to that HTTPS origin and supply a production replica set. Production cookies require HTTPS.
- Before a release, create an Atlas snapshot and restore it to an isolated cluster. Compare collection counts, exercise a test login and check a project and task. Keep the previous image and snapshot until validation completes. Database snapshots do not restore Cloudinary assets.
