# CivicLens Firestore Security Specification

## Phase 0: Core Data & RBAC Invariants

1. **Zero Client Admin Writes**: No client (not even an existing admin) may create, update, or delete any document under `/admins/{adminId}`.
2. **Read-Own Admin Document Only**: An authenticated user may only `get` `/admins/{request.auth.uid}`. `list` is denied.
3. **Database-Only Admin Identity**: `isAdmin()` checks strictly `isSignedIn() && exists(/databases/$(database)/documents/admins/$(request.auth.uid))`. No client role toggles, custom claims, or hardcoded emails are trusted.
4. **Private PII Isolation**: Real names, phone numbers, and email addresses live exclusively in `/users/{uid}`. Only `request.auth.uid == uid` may `get`, `create`, or `update` `/users/{uid}`. `list` and `delete` are denied. Shadow role fields (`role`, `isAdmin`) are blocked by `hasOnly()`.
5. **No PII on Public Issues**: `/issues/{issueId}` rejects unexpected fields via `hasOnly()` and restricts `reportedBy` to generic labels (`Citizen`, `Guest Citizen`, `Registered Citizen`).
6. **Admin-Only Status, Department, and After-Photo Controls**:
   - Only `isAdmin()` can change an issue's `status` (except citizen reopen from `Resolved` → `Pending`), `department`, `resolutionNote`, or `hasAfterPhoto`.
   - Only `isAdmin()` can create, update, or delete `/issues/{issueId}/photos/after`.
   - Resolving an issue strictly requires `/issues/{issueId}/photos/after` to exist after the batch commit.
7. **Citizen Capabilities**:
   - Create new issues with `status: 'Pending'`, `upvotes: 1`, `reopenedCount: 0`, `hasAfterPhoto: false`, `reportedByUid: request.auth.uid`, and atomic self-upvote creation.
   - Upload a `before` photo (`/issues/{issueId}/photos/before`) strictly during creation of their own issue (size <= 750 KB, JPEG/WebP/PNG data URL).
   - Toggle exactly one upvote per issue atomically (`+1` with upvote docs created / `-1` with upvote docs deleted).
   - Reopen a `Resolved` issue back to `Pending` (`reopenedCount + 1`, `timeline.size() + 1`, strictly limited keys).
   - Cannot modify any other field on any issue.

## Dirty Dozen Attack Payloads (All Must Return `PERMISSION_DENIED`)

1. Citizen writes `/admins/{uid}` (`{ grantedAt: request.time }`) — blocked (`allow write: if false`).
2. Citizen reads `/admins/{otherUid}` — blocked (`request.auth.uid == adminId`).
3. Citizen lists `/admins` — blocked (`allow list: if false`).
4. Citizen reads `/users/{otherUid}` to steal phone/email — blocked (`request.auth.uid == uid`).
5. Citizen injects `isAdmin: true` or `role: 'admin'` into `/users/{uid}` on create/update — blocked (`hasOnly()`).
6. Citizen updates `issues/{id}` with `{ status: 'In Progress' }` or `{ department: 'HMWSSB' }` — blocked (no demo status branch; only `isAdmin()` allowed).
7. Citizen creates or overwrites `/issues/{id}/photos/after` — blocked (`isAdmin()` required).
8. Citizen updates `issues/{id}` with `{ title: 'Hacked' }` or `{ severity: 'Critical' }` — blocked (`affectedKeys().hasOnly()`).
9. Citizen creates issue with `reportedBy: 'Jane Doe +91 9876543210'` — blocked (`reportedBy in ['Citizen', 'Guest Citizen', 'Registered Citizen']`).
10. Citizen creates issue with `phone` or `email` field — blocked (`hasOnly()`).
11. Citizen creates duplicate upvote doc or bumps `upvotes` by `+2` — blocked (`existsAfter` + `+1` exact check).
12. Citizen reopens a `Pending` issue (not `Resolved`) or omits incrementing `reopenedCount` — blocked (`existing().status == 'Resolved' && incoming().reopenedCount == existing().reopenedCount + 1`).
