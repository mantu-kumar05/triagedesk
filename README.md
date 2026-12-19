# TriageDesk

**Bug triage with severity-based SLAs.** TriageDesk is a MERN application for small engineering teams to report issues, prioritize them by severity, assign ownership, and track progress against resolution deadlines.

## The problem

A flat issue list makes it difficult to distinguish urgent production problems from low-impact defects or to see whether work is at risk of missing a promised resolution time. TriageDesk combines a team issue board, role-based workflows, and live SLA indicators so teams can see what needs attention.

## Features and workflows

- **Report and prioritize issues:** create an issue with a title, description, and Critical, High, Medium, or Low severity.
- **Track severity-based deadlines:** deadlines are 4, 24, 72, and 168 hours respectively, measured from issue creation. The interface shows On track, At risk, Breached, Met, or Missed.
- **Assign and work issues:** leads can assign issues and change severity. A member can pick up an unassigned Open issue; that member becomes its assignee.
- **Move issues through a controlled workflow:** Open → In Progress → Resolved → Closed, with reopening and moving In Progress issues back to Open also supported. The server validates transitions and permissions.
- **Collaborate and audit:** add comments and review issue history, including status and assignment actions.
- **Find work:** filter the board by severity, assignee, and SLA state, or search issue titles. The dashboard summarizes SLA counts, on-time resolutions, and average resolution time.

### Roles

- **Lead:** can assign issues, change severity, make allowed status changes, and close resolved issues.
- **Member:** can report issues, pick up unassigned work, and change status on issues assigned to them; members cannot close issues.

The server enforces permissions; hiding or showing a UI control is not the security boundary.

## Screenshots

![Issue board with SLA indicators](screenshots/board.png)
![Issue details, comments and history](screenshots/issue-detail.png)
![Board filters](screenshots/filters.png)

## Technology

| Area | Technologies |
|---|---|
| Database | MongoDB, Mongoose |
| Backend | Node.js, Express, JWT authentication, Zod validation, bcryptjs, Helmet |
| Frontend | React 18, Vite, CSS |
| Backend tests | Node.js built-in test runner, Supertest, mongodb-memory-server |

## Architecture

```text
client/                         server/
  src/App.jsx                     src/app.js, src/server.js
  src/api.js                      src/routes/ (auth, users, issues, stats)
  src/components/                 src/middleware/ (auth, error)
    Board.jsx                     src/models/ (User, Issue)
    IssueForm.jsx                 src/services/ (sla, transitions)
    IssueDetail.jsx               tests/
    SlaBadge.jsx
        │                              │
        └──── REST API with JWT ───────┤
                                       ▼
                                    MongoDB
```

The frontend calls the Express API through the shared `client/src/api.js` helper. The API routes validate requests, authenticate users, and enforce role and transition rules. `server/src/services/sla.js` calculates deadlines and current SLA state; `server/src/services/transitions.js` defines allowed status changes and status permissions. Mongoose stores users and issues, with comments and history embedded in issue documents.

**Key design decisions**

- **Business rules are pure functions.** The SLA and transition rules have no database or clock inside, so they are easy to test thoroughly.
- **SLA state is derived, not stored.** It depends on the current time, so it is calculated when an issue is read. Only the deadline is stored, and it is recalculated if the severity changes.
- **Comments and history are embedded** in the issue document because they are always read together with the issue.

## Requirements

- Node.js 18 or newer and npm.
- MongoDB, local or hosted (for example a free MongoDB Atlas cluster). The backend uses `MONGODB_URI`.

## Setup

### 1. Configure and run the backend

From the project directory:

```bash
cd server
npm install
```

Create `server/.env` using `server/.env.example` as a template, and replace the placeholders with your own values:

```dotenv
PORT=5000
MONGODB_URI=<your-mongodb-connection-string>
JWT_SECRET=<your-long-random-secret>
CLIENT_ORIGIN=http://localhost:5173
```

Do not commit `.env` or put real credentials in documentation. Production requires `JWT_SECRET`; the development-only fallback is not appropriate for deployment.

Start the API:

```bash
npm run dev
```

The default local API address is `http://localhost:5000`. (Opening it in a browser shows a "Route not found" message because the API has no web page of its own; use the frontend below.)

### 2. (Optional) Seed demo data

In another terminal:

```bash
cd server
npm run seed
```

**Warning:** the seed script deletes existing users and issues in the database selected by `MONGODB_URI` before inserting demo data. Use a disposable local or assessment database, not a database containing data you need.

### 3. Run the frontend

In another terminal:

```bash
cd client
npm install
npm run dev
```

Open the Vite address shown in the terminal (default: `http://localhost:5173`). In development, Vite proxies `/api` requests to `http://localhost:5000`.

## Demo login

After running the seed command, the seeded test accounts are:

| Account | Role |
|---|---|
| `lead@triagedesk.test` | Lead |
| `asha@triagedesk.test` | Member |
| `ravi@triagedesk.test` | Member |

All seeded accounts use the password `Password@123` (demo data only, not a real credential).

If you skip the seed, register a new account on the login page; the first registered account becomes the lead.

## Tests and build

Run the backend tests:

```bash
cd server
npm test
```

The suite covers SLA calculations, status and permission rules, API validation and authentication, and API workflows against an in-memory MongoDB. The first API-test run needs internet access to download the MongoDB binary.

Run only the pure-function unit tests:

```bash
cd server
npm run test:unit
```

Build the frontend for production:

```bash
cd client
npm run build
```

**Verified locally:** backend `npm test` passed with **46 tests and 0 failures**; frontend `npm run build` completed successfully. These are local results, not a claim about a hosted deployment. The app is not deployed; run it locally with the steps above.

## Code0 development activities

Code0 runs on the GitHub Copilot CLI, which I installed and signed in to before using it in VS Code. For every task below, I read the changes before accepting them and re-ran the tests myself.

### 1. Traced the issue lifecycle
- **Task:** Understand how an issue moves from Open to Resolved and who is allowed to do it.
- **How Code0 helped:** It inspected the issue route, the transition service, the SLA service and the model, and summarized the allowed status changes and the lead/member permissions.
- **What I verified:** I opened `routes/issues.js` and `services/transitions.js` and checked the summary against the code. I also tried each status change as a lead and as a member in the app.
- **Outcome:** The workflow and roles are documented in this README.

### 2. Checked SLA deadline rules
- **Task:** Prove that the deadlines match the severity rules.
- **How Code0 helped:** It added focused tests showing that Critical, High, Medium and Low deadlines are 4, 24, 72 and 168 hours after creation.
- **What I verified:** I ran `npm run test:unit`, and I changed an expected value to check that the test fails when it should.
- **Outcome:** The SLA rules are covered by tests that pass.

### 3. Expanded API validation coverage
- **Task:** Test that bad input and missing logins are handled properly.
- **How Code0 helped:** It added API tests for a missing title, an invalid severity or status, and unauthenticated requests.
- **What I verified:** I read each test, ran `npm test`, and confirmed the API returns 400 or 401 as expected.
- **Outcome:** The API suite passes.

### 4. Fixed issue-pickup races
- **Task:** Stop two people from picking up the same unassigned issue at the same time.
- **How Code0 helped:** It made pickup one atomic update that only succeeds if the issue is still open and unassigned, and added regression tests for simultaneous pickups and a lead assigning while a member picks up.
- **What I verified:** I read the new update logic in `routes/issues.js` and checked that the new tests fail on the old code and pass on the new code. I ran the whole suite.
- **Outcome:** Only one pickup can win, and the full backend suite passes.

### 5. Improved board filtering and runtime configuration
- **Task:** Make filters easier to reset and avoid an insecure default secret in production.
- **How Code0 helped:** It added a "Clear filters" control and made production startup require `JWT_SECRET`, while keeping the development fallback.
- **What I verified:** I used the Clear filters button in the browser, tried starting the server in production mode without `JWT_SECRET`, and ran the frontend build and the backend tests.
- **Outcome:** The build and the tests pass.

## Current limitations

- SLAs use wall-clock hours; weekends and holidays count.
- The board refreshes periodically and after actions; it does not use live sockets.
- The app supports one team and has no project or workspace separation.
- The issue list is limited to 500 records and has no pagination.
- There are no email or chat notifications for breached issues.
- Users cannot promote or demote roles through the UI; the first registered account becomes the lead.

## Future improvements

Email or Slack alerts for breached issues, business-hours SLAs, projects and teams, pagination, drag and drop, and CSV export of SLA reports.