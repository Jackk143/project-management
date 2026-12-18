# Implementation roadmap

The application includes all nine phases. The local test suite uses a disposable MongoDB replica and headless Chrome. It simulates the mail provider, Cloudinary uploads and model responses.

## Remaining deployment checks

- Configure the production mail sender, Cloudinary account and AI endpoint, then repeat provider tests with disposable data.
- Run the CI workflow in the full repository, test the Docker image behind HTTPS and rehearse an Atlas snapshot restore in a separate cluster.

## Acceptance checklist

| Phase | Deliverable | Acceptance check |
| --- | --- | --- |
| 1 | Accounts and sessions | Register, sign in, edit name and username, change password, renew a session and sign out. Reject old credentials. |
| 2 | Projects and teams | Set project dates, browse archives, invite existing users, accept or decline invitations, leave and transfer ownership. Verify permissions for every role. |
| 3 | Tasks | Move cards between Kanban columns, save subtasks, filter by assignee or deadline and verify changes after reload. |
| 4 | Collaboration | Post comments, mention teammates, read project activity and manage unread notifications. |
| 5 | Email | Verify email addresses, recover passwords and deliver invitations and deadline reminders. |
| 6 | Dashboard and usability | Review personal tasks, workload, overdue work and progress on mobile and desktop. |
| 7 | Release preparation | Exercise end-to-end flows, review permissions and validation, run CI and rehearse deployment and restore. |
| 8 | Cloudinary | Configure storage, test project files, task attachments, profile pictures and cleanup with disposable assets. |
| 9 | AI | Connect the assistant, validate project isolation, confirm changes before execution and check offline behavior. |

Email is read-only. Verification can be requested in Settings. Password changes require signing in again.
