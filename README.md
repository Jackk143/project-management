# ProjectFlow

See [ROADMAP.md](ROADMAP.md) for the phase checklist and [the project structure guide](docs/ProjectFlow-Project-Structure.pdf) for the architecture overview.

## Repository layout

- `frontend/` contains the active React application.
- `backend/` contains the API, database models and tests.
- `docs/` contains the project guide and UI previews.
- `archive/` contains the retired UI, previous patch and local validation artifacts.
- `.github/` contains CI workflows.

## Local development

Use Node 24, npm and a MongoDB replica set such as Atlas. Invitations and ownership transitions require transactions. Run these commands in the project root.

```
npm ci
npm run setup
```

On a fresh installation copy backend/.env.example to backend/.env. Retain existing settings on upgrades. Set MONGODB_URI and independent random JWT_SECRET and REFRESH_TOKEN_SECRET values. Start `npm run backend` and `npm run dev` in separate terminals. Open http://localhost:5173. Use FRONTEND_URL for trusted browser origins separated by commas, with the canonical email link origin first. The Vite proxy targets localhost port 5081 for development. Override API_PROXY_TARGET in the shell or VITE_API_URL at build time.

## Walkthrough

1. Configure email before signup. Enter the six-digit code within ten minutes to register, sign in and open Settings to edit your profile. Password changes and logout revoke the account's sessions.
2. Create a project with optional dates. Use Manage project to edit or archive it. Search and select Archived on Projects.
3. Invite an existing account by email or username. Recipients respond in Inbox. Owners and admins can cancel pending invitations. Transfer ownership before leaving an owned project.
4. Open Tasks and switch between Table and Board. Drag a task or use its status selector. Expand Checklist & comments for subtasks, files and mentions.
5. Inbox shows the latest 100 project events, refreshed every 30 seconds. Dashboard shows open workloads, personal tasks and overdue counts. Dates use calendar days in UTC.

## Email setup

Use `MAIL_PROVIDER=resend` in backend/.env. Set RESEND_API_KEY and use a sender on a verified domain for MAIL_FROM. The onboarding@resend.dev test sender can only deliver to your own Resend account address. Run `npm run email:check` to check local settings offline. Restart the backend after editing .env. Use a public HTTPS address for FRONTEND_URL before sharing links externally.

For optional Gmail SMTP, set MAIL_PROVIDER=gmail, GMAIL_USER and GMAIL_APP_PASSWORD.

## GitHub development workflow

For local development, use `http://localhost:5173/api/github/callback` as the redirect URI, leave installation OAuth off, and start authorization from ProjectFlow. Set FRONTEND_URL to `http://localhost:5173`, configure the client ID, client secret and cookie key, and leave GITHUB_WEBHOOK_SECRET empty. While Tasks is visible, polling checks up to five eligible task branches per minute. Use Sync issue in the Issues tab to pull issue changes locally.

### Deployment and app permissions

1. Register a GitHub App. Serve the API and UI on the same HTTPS origin and set that origin first in FRONTEND_URL. Set the callback to `https://your-domain/api/github/callback` and the webhook to `https://your-domain/api/github/webhook`. Keep SSL verification enabled.
2. Request repository Contents, Pull requests and Issues read/write access, plus Metadata and Actions read access. Subscribe to Push, Pull request, Pull request review and Issues. Install the app on selected repositories. For an existing installation, approve the updated permissions on GitHub. Configure required reviews and checks in GitHub branch protection.
3. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in the server environment. Generate two independent secrets with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Use one as GITHUB_COOKIE_KEY and the other as GITHUB_WEBHOOK_SECRET. Enter the same webhook secret on GitHub. Restart the API. Keep callback query strings and cookies out of access logs.
4. In project details, connect your GitHub account and enter owner/repository. Linking requires a ProjectFlow owner or admin with repository admin rights. Members see repository names, task branches and review information. Grant GitHub write access separately to contributors. Sessions last up to eight hours. Reconnect after expiry.
5. Assign a task, expand Checklist & comments / GitHub on Tasks, select the repository and create a branch. The assignee or a manager can do this. Copy the clone commands, commit locally, push and create a pull request. Task titles become pull request titles. Review and merge on GitHub. Refresh Tasks to see webhook updates.
6. Before rollout, verify with a sandbox repository. Check denied access, branch creation, push, review, close, reopen and merge. Inspect GitHub delivery logs and redeliver failed webhooks. Unlinking stops sync. Relink the same repository to resume.

### Using the repository workspace

In Projects, open a project and click Browse repositories to see the installations and repositories available to your GitHub account. Select one and click Link repository. Open workspace shows files, branches, commits, pull requests, issues and Actions. Choose a branch to browse its code, history and workflow runs. Text previews are limited to 200 KB and directories to 1,000 entries. Follow the GitHub links for larger files and complete diffs.

Contributors with GitHub write access can create branches and submit reviews. Project owners and admins can confirm merges after inspecting the changes. GitHub enforces its repository rules. Refresh after a new push or while GitHub calculates conflicts.

Managers can import an issue as a task. The issue title becomes visible to project members. Sync issue refreshes a linked task. Local title edits are preserved. Signed Issues deliveries update linked tasks on the server. Closing an issue completes a task unless it has a development branch, in which case merging the pull request controls completion. Publish explicitly sends the task title and open or closed state to GitHub. Issue comments, labels and assignees stay on GitHub.

## Optional providers

- Verification starts in Settings. Recovery and verification links expire after 30 minutes. Verified recipients can receive invitation emails. An hourly check sends a reminder for open tasks due within the next 24 hours. Run one scheduler instance.
- Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET for profile photos, project files and attachments. Owners and admins can upload project files. Task deletion keeps attachments in project files. Project deletion removes remote files before database records. If cleanup fails, correct storage access and retry. Uploaded URLs use public Cloudinary delivery. Do not use for confidential files without switching to authenticated delivery.
- Set AI_CHAT_ENDPOINT to a trusted chat-completions endpoint, AI_MODEL and AI_API_KEY, or use AI_SERVICE_URL with a service accepting POST /agent/chat. Only the provider key is sent as bearer authentication. The assistant sends the question and up to 100 current project task summaries. Without a provider, progress summaries, overdue lists and explicit task drafts still work. Try "Create task: Review release". Confirm the draft to save it.

## Verification and delivery

- `npm run lint`, `npm test` and `npm run build` check the app and build frontend/dist.
- `npm run e2e` uses installed Chrome, a disposable replica and simulated email, storage and AI. Its first run downloads a MongoDB binary. No Atlas URI is required.
- The root CI workflow runs these checks. Use the root as the repository for full-stack CI. The existing backend directory has its own Git metadata.
- Build a single container with `docker build -t projectflow .`. Pass production settings at runtime with `docker run --env-file backend/.env -e PORT=5000 -p 5000:5000 projectflow`. Put the service behind HTTPS, set FRONTEND_URL to that HTTPS origin and supply a production replica set. Production cookies require HTTPS.
- Before a release, create an Atlas snapshot and restore it to an isolated cluster. Compare collection counts, exercise a test login and check a project and task. Keep the previous image and snapshot until validation completes. Database snapshots do not restore Cloudinary assets.
