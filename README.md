# CivicLens

**Report it. Track it. Resolve it.**

CivicLens is a full-stack civic issue reporting and tracking web app that helps residents document local infrastructure problems with photo evidence and GPS coordinates, and lets municipal administrators triage, assign, and close reports with photographic proof.

**Live App:** https://civiclens-khaki-psi.vercel.app/

## Screenshots

No screenshots are committed yet. Add real captures from the live site (for example, `docs/screenshots/landing.png`, `docs/screenshots/report-issue.png`, `docs/screenshots/explore-map.png`, `docs/screenshots/admin-dashboard.png`, and `docs/screenshots/issue-detail.png`) and embed them here before final submission.

---

## Problem

Residents routinely encounter potholes, overflowing garbage bins, damaged streetlights, blocked drains, and water leaks, but reporting them is fragmented:

- Photos lack clear timestamps or location context.
- Multiple people submit duplicate reports for the same hazard instead of rallying behind one record.
- Citizens rarely get transparent visibility into whether a complaint has been reviewed, assigned, or actually repaired.

## Solution

CivicLens provides a single real-time reporting workflow backed by Cloud Firestore and server-side Gemini image analysis:

- Citizens capture or upload a photo; Gemini checks whether it depicts a civic issue and pre-fills structured details (which stay fully editable).
- Nearby duplicate detection flags similar open issues within **50 m** so residents can upvote instead of duplicating.
- Reports sync live across all connected devices, with an auditable timeline from **Pending** → **In Progress** → **Completed** (requiring an after evidence photo).

---

## Features

### Citizen Portal
- **Guest or email/password access:** Continue immediately as a guest (Firebase Anonymous Auth) or sign in / register with email and password. Registering from a guest session links credentials (`linkWithCredential`) so existing guest reports and upvotes stay attached to the same account.
- **Photo capture or gallery upload:** Capture directly in-app (recording timestamp, GPS coordinates, and accuracy in meters) or upload a JPG, PNG, or WebP image from the gallery (explicitly marked *Location not verified*).
- **Gemini-assisted triage:** Automatically analyzes uploaded photos to suggest category, severity, title, description, and a one-line severity reason. Non-civic photos show a warning; if analysis fails or is unavailable, manual entry continues seamlessly.
- **In-app department routing:** Automatically assigns reports to a department label based on category (`HMWSSB`, `TGSPDCL`, or a selectable municipal corporation: `GHMC`, `Secunderabad Cantonment Board`, `Cyberabad`, or `Malkajgiri`). *Departments are routed in-app only and are not integrated with real government systems.*
- **50 m duplicate detection:** Checks open issues in the same category within 50 meters and prompts citizens to upvote the existing report instead.
- **Interactive map & filters:** Explore live reports on an OpenStreetMap/Leaflet map with search (by street, issue ID, or keyword) and status, category, and severity filters.
- **One-vote-per-user upvoting:** Atomic Firestore batch updates keep upvote counts accurate and prevent duplicate votes.
- **Live dashboards, detail timeline & complaint draft:** Track live summary counts across Firestore reports, view resolution timeline and activity history, compare before/after photos, and generate a copyable / `mailto:` complaint email draft (with the recipient left blank so the user supplies the official address).
- **Reopen completed issues:** *Any signed-in user (including guests)* can reopen a completed/resolved issue with an optional reason, moving it back to `Pending` and incrementing `reopenedCount`.

### Admin Console (`/admin`)
- **Strict database-backed access:** Visible and accessible only when `/admins/{uid}` exists in Firestore for the signed-in user. Admin state clears immediately on logout or account switch.
- **Live overview & analytics:** Real-time metric cards (Total, Pending, In Progress, Completed), category and severity distribution charts, citywide issue map, and status/department filters.
- **Workflow actions (desktop table, mobile cards, and `/issues/:id`):**
  - **Review & Assign** on `Pending` issues moves status to `In Progress` and logs the assignment to the timeline.
  - **Mark as Completed** on `In Progress` issues opens a modal requiring an after evidence photo (plus an optional note), updates the issue status, and displays **Completed** across the UI (stored internally as `'Resolved'` for compatibility with existing Firestore rules and records).
- **Department reassignment & routing rules:** Reassign individual issues, configure category-to-department mapping preferences, draft complaint emails, or clear all issues with a two-step confirmation.

---

## How Gemini Is Used

When a citizen clicks to analyze a photo on `/citizen/report`, the browser sends a base64 image data URL (`JPG`, `PNG`, or `WebP`, kept under 4 MB) to `POST /api/analyze-issue`.

- The serverless handler (`api/analyze-issue.ts` on Vercel; matching route in `server.ts` for local dev) calls the **`@google/genai`** SDK Interactions API (`ai.interactions.create`) with model **`gemini-helium`**, `store: false`, and `thinking_level: 'low'`.
- `GEMINI_API_KEY` stays **strictly server-side** and is never sent to the browser.
- A JSON schema forces structured output containing:
  - `isCivicIssue` (`boolean`) — warns if the image is not a public infrastructure issue
  - `category` (`Pothole`, `Garbage Overflow`, `Damaged Streetlight`, `Drainage Issue`, `Water Leakage`)
  - `severity` (`low`, `medium`, `high`)
  - `title` (concise summary)
  - `description` (1–2 factual sentences)
  - `severityReason` (single-line justification)
- Citizens can review and edit every suggested field before submitting (and can also manually pick `Critical` severity). If the server key is missing, rate-limited, or Gemini fails, the form falls back cleanly to manual submission.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Lucide React
- **Maps:** Leaflet + OpenStreetMap tiles
- **Backend / API:** Vercel Serverless Functions (`api/analyze-issue.ts`, `api/firebase-config.ts`) and Express (`server.ts`) for local development
- **AI:** `@google/genai` (Interactions API, `gemini-helium`)
- **Auth & Database:** Firebase Authentication (Anonymous + Email/Password) & Cloud Firestore (project database `(default)`)
- **Tooling:** Vitest, ESLint + `@firebase/eslint-plugin-security-rules`, `tsc --noEmit`

---

## Architecture

```mermaid
flowchart LR
    U[Citizen / Admin Browser<br/>React + Vite + Leaflet]
    A[Firebase Auth<br/>Anonymous & Email/Password]
    F[(Cloud Firestore<br/>issues, photos, upvotes,<br/>users, admins)]
    S[/Vercel Serverless Functions<br/>or Express server.ts/]
    G[Google Gemini API<br/>gemini-helium]
    M[OpenStreetMap Tiles]

    U -->|Sign in / Link guest| A
    U <-->|Real-time onSnapshot &<br/>atomic writeBatch| F
    U -->|GET /api/firebase-config<br/>public web config only| S
    U -->|POST /api/analyze-issue<br/>base64 photo| S
    S -->|Server-side GEMINI_API_KEY| G
    U -->|Map tiles| M
```

### Firestore Data Model
- `issues/{issueId}` — Public civic issue metadata (no base64 photos or user PII; `reportedBy` restricted to generic labels).
- `issues/{issueId}/photos/{before|after}` — Separate compressed image documents (each ≤ 750 KB, JPEG/PNG/WebP data URL).
- `issues/{issueId}/upvotes/{uid}` and `users/{uid}/upvotes/{issueId}` — Synchronized upvote uniqueness markers.
- `users/{uid}` — Private user profile (`fullName`, `phone`, `email`, owner-only access).
- `admins/{uid}` — Console/Admin-SDK-managed allowlist granting admin privileges.

---

## Folder Structure

```text
.
├── api/
│   ├── analyze-issue.ts        # Vercel serverless Gemini photo analysis endpoint
│   └── firebase-config.ts      # Public Firebase web config runtime endpoint
├── src/
│   ├── __tests__/
│   │   └── civicLogic.test.ts  # Vitest tests for routing, 50 m duplicates & validation
│   ├── assets/images/          # Bundled landing/category imagery
│   ├── components/
│   │   ├── auth/               # RequireAdmin route guard
│   │   ├── issues/             # Camera modal, complaint draft, map, resolve modal, cards, charts
│   │   ├── layout/             # Public header/footer, dashboard shell, mobile bottom nav
│   │   └── ui/                 # Badges, buttons, cards, error boundary, sync banner, state views
│   ├── config/
│   │   └── departments.ts      # In-app category → department routing helpers
│   ├── context/
│   │   └── IssuesContext.tsx   # Auth state, Firestore listeners & atomic mutations
│   ├── data/                   # Category catalog & navigation links
│   ├── hooks/
│   │   └── useUserLocation.ts  # Browser geolocation hook
│   ├── lib/
│   │   └── firebase.ts         # Firebase initialization & error formatting
│   ├── pages/                  # Route pages (Landing, Login, Register, Citizen, Report, Explore, Admin, IssueDetail, NotFound)
│   ├── types/
│   │   └── civic.ts            # Shared TypeScript enums & interfaces
│   ├── utils/
│   │   ├── authErrors.ts       # Firebase Auth error mapping
│   │   ├── geo.ts              # Haversine distance, duplicate check & image compression
│   │   └── validation.ts       # Report form validation aligned with firestore.rules
│   ├── App.tsx                 # Route definitions
│   ├── index.css               # Tailwind CSS v4 entry
│   └── main.tsx                # React mount
├── .env.example                # Blank environment variable template
├── eslint.config.js            # Firestore rules ESLint config
├── firebase-blueprint.json     # Firestore data blueprint
├── firestore.rules             # Cloud Firestore security rules
├── LICENSE                     # MIT License
├── security_spec.md            # Security invariants & test scenarios
├── server.ts                   # Express + Vite local development server
├── vercel.json                 # Vercel SPA rewrites & function timeout
└── vite.config.ts              # Vite build configuration
```

---

## Citizen & Admin Workflows

### Citizen Workflow
1. Open the app and **Continue as Guest** or **Register / Sign In** (guest reports stay linked after registering).
2. Navigate to **Report Issue**, capture a live photo (GPS + timestamp) or upload from gallery.
3. Let Gemini inspect the photo and pre-fill fields (or fill manually); review/edit all fields and set location via GPS or map pin.
4. Review any **50 m duplicate** prompt to upvote an existing open issue instead.
5. Submit once — the issue, `before` photo, and initial upvote commit atomically to Firestore and appear live across devices.
6. Browse `/citizen/explore`, filter/search, upvote once, view `/issues/:id` timeline/photos, draft a complaint email, or reopen a completed issue.

### Admin Workflow
1. Sign in with an account whose UID exists in `admins/{uid}`.
2. Open `/admin` to inspect live metrics, charts, citywide map, and department/status filters.
3. Click **Review & Assign** on a `Pending` issue (from the table, mobile card, or `/issues/:id`) to move it to `In Progress`.
4. Click **Mark as Completed** on an `In Progress` issue, upload a required **after evidence photo** (plus optional note), and confirm.
5. Optionally reassign departments, adjust routing rules, draft a complaint email, or clear all records.

---

## Security

Full invariants and attack-vector checks are documented in [`security_spec.md`](./security_spec.md) and enforced in [`firestore.rules`](./firestore.rules):

- **Database-only admin checks:** `isAdmin()` checks solely `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`. No client can create, update, delete, or list `/admins`.
- **PII isolation:** Real names, emails, and phone numbers are stored only in `/users/{uid}` (readable/writable only by `uid`). Public `/issues` documents reject unexpected keys via `hasOnly()` and restrict `reportedBy` to generic labels (`Citizen`, `Guest Citizen`, `Registered Citizen`).
- **Schema & size validation:** Issue fields, status enums, coordinate bounds, photo MIME types, and 750 KB photo limits are enforced on every write.
- **Atomic operations:** Upvotes (`+1`/`-1`) require synchronized upvote docs in the same batch; closing an issue requires `/issues/{issueId}/photos/after` to exist after commit.
- **Server-side secrets:** `GEMINI_API_KEY` is never exposed to the client; `/api/firebase-config` returns only public Firebase web client configuration.
- **Reopen rule note:** By design in the current rules, **any signed-in user (including anonymous guests)** can reopen a resolved/completed issue back to `Pending` with an incremented `reopenedCount`.

---

## Local Setup & Deployment

### Prerequisites
- Node.js 20+
- A Firebase project with **Authentication** (Anonymous and Email/Password enabled) and **Cloud Firestore** (`(default)` database)
- A Google Gemini API key

### Environment Variables
Copy `.env.example` to `.env` (never commit `.env`) and fill in your values:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Server only | Google Gemini API key used by `/api/analyze-issue` |
| `VITE_FIREBASE_API_KEY` | Client / Server | Firebase Web API key |
| `VITE_FIREBASE_APP_ID` | Client / Server | Firebase Web App ID |
| `VITE_FIREBASE_AUTH_DOMAIN` | Client / Server | Firebase Auth domain |
| `VITE_FIREBASE_DATABASE_ID` | Client / Server | Optional Firestore database ID (leave blank for `(default)`) |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Client / Server | Firebase Messaging Sender ID |
| `VITE_FIREBASE_PROJECT_ID` | Client / Server | Firebase Project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Client / Server | Firebase Storage bucket |

> Note: Keep `.env.example` with blank values only. On Vercel, add these variables in **Project Settings → Environment Variables**.

### Commands
```bash
npm install          # Install dependencies
npm run dev          # Start Express + Vite dev server on port 3000
npm test             # Run Vitest unit tests
npm run lint         # Type-check with tsc --noEmit
npm run build        # Production build to dist/
npx eslint firestore.rules   # Lint Firestore security rules
```

### Publishing Firestore Rules & Adding an Admin
1. Deploy `firestore.rules` to your Firebase project (via Firebase Console → Firestore → Rules, or Firebase CLI).
2. In Firebase Console → **Authentication → Users**, create or locate the user and copy their **User UID**.
3. In **Firestore Database** (`(default)`), create collection **`admins`** if it does not yet exist, and add a document with **Document ID = exact User UID** (e.g., field `active: true`).
4. Refresh or sign out/in — admin controls activate automatically.

### Vercel Deployment
The repo includes `vercel.json` configured for SPA rewrites and the `api/analyze-issue.ts` serverless function (`maxDuration: 30`). Push to your connected Git repository or run `vercel --prod` after setting the environment variables above.

---

## Limitations

- **No government system integration:** Department routing (`HMWSSB`, `TGSPDCL`, municipal corporations) is handled entirely in-app; reports are not automatically dispatched to municipal APIs, and complaint emails are drafted manually with blank recipients.
- **Open reopen permissions:** Any signed-in user (including anonymous guests) can reopen a completed/resolved issue back to `Pending`.
- **Internal status value naming:** The UI displays **Completed**, while Firestore stores the enum value `'Resolved'` to keep security rules and existing documents compatible.
- **Photo storage & limits:** Compressed photos are stored directly in Firestore subdocuments capped at **750 KB** each (rather than Cloud Storage), and requests to `/api/analyze-issue` are capped at ~4 MB base64.
- **Query caps:** The main real-time listener loads up to 150 issues and up to 200 user upvotes per session.
- **Client-side routing rules:** Admin category-to-department routing rule changes are saved in browser `localStorage` rather than synced to Firestore.
- **Sign-in required for reads:** Firestore rules require authentication (guest anonymous or email/password) before reading live issue counts, maps, or feeds.
- **Connectivity & notifications:** OpenStreetMap tiles require internet access, and there are no email/SMS/push notifications.
- **Severity mapping:** Gemini returns `low`, `medium`, or `high`; `Critical` can only be selected manually.

---

## Next Steps

- Move before/after photos to Firebase Storage with signed upload validation.
- Sync admin department-routing configuration to a Firestore config document instead of `localStorage`.
- Restrict issue reopening to the original reporter, verified accounts, or admins (with photo proof of recurrence).
- Add pagination/cursor queries beyond the 150-issue live feed cap.
- Integrate verified municipal webhook/email dispatch and status-change notifications.
- Add automated end-to-end tests covering auth, reporting, duplicate detection, and Firestore security rules via the Firebase Emulator Suite.

---

## License

This project is licensed under the [MIT License](./LICENSE).
