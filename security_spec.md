# CivicLens Firestore Security Specification

## 1. Data Invariants
1. Every read and write requires Firebase Authentication (`request.auth != null`), including Anonymous Auth sessions.
2. Each issue document `/issues/{issueId}` stores compact metadata only (no base64 photos). Compressed before/after photos live separately in `/issues/{issueId}/photos/before` and `/issues/{issueId}/photos/after` and must never exceed `750,000` bytes.
3. On creation, `reportedByUid` must equal `request.auth.uid`, `status` must be `'Pending'`, `upvotes` must be `1` (with atomic upvote docs created in the same batch), `createdAt == request.time`, and `updatedAt == request.time`.
4. One upvote per user per issue: `/issues/{issueId}/upvotes/{uid}` requires `uid == request.auth.uid` and must atomically increment/decrement the parent issue's `upvotes` by exactly `1` while mirroring `/users/{uid}/upvotes/{issueId}`.
5. Marking an issue `Resolved` requires `hasAfterPhoto == true` and an existing/created `/issues/{issueId}/photos/after` document (`existsAfter(...)`).
6. Core identity and location fields (`id`, `reportedByUid`, `createdAt`, `category`, `lat`, `lng`, `coordinates`, `title`, `description`, `location`, `district`) are immutable after creation (except by a verified `isAdmin()`).
7. Deleting issues or photos is strictly restricted to verified admins (`exists(/admins/{uid})` or verified admin email). Anonymous users cannot wipe the database.
8. **Known Demo Admin Role Limit**: CivicLens currently provides a client-side role toggle (`Citizen` / `Administrator`) on the Login page. Because Anonymous Auth does not issue trusted admin claims, status transitions (`Pending` ↔ `In Progress` → `Resolved`) currently allow authenticated demo sessions while enforcing strict schema validation, allowed key checks, and mandatory after-photo evidence on resolution. For production, remove `isDemoStatusTransition()` from `firestore.rules` and assign real admin UIDs in `/admins/{uid}` via the Firebase Console or Admin SDK.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read/write**: Calling `getDocs('/issues')` or `setDoc('/issues/CL-1001', ...)` with `request.auth == null` → `PERMISSION_DENIED`.
2. **Identity spoofing on create**: Setting `reportedByUid: 'someone_else'` when creating `/issues/CL-1002` → `PERMISSION_DENIED`.
3. **Ghost / shadow field injection**: Adding `isVerified: true` or `adminApproved: true` to `/issues/CL-1003` → `PERMISSION_DENIED`.
4. **Oversized photo payload**: Writing a `1,050,000`-char `dataUrl` to `/issues/CL-1003/photos/before` → `PERMISSION_DENIED`.
5. **Embedded base64 in issue metadata**: Passing `beforePhotoUrl: 'data:image/jpeg;base64,...'` (>500 chars) on `/issues/CL-1004` → `PERMISSION_DENIED`.
6. **ID poisoning**: Creating `/issues/` with a 200-char or invalid-character ID → `PERMISSION_DENIED`.
7. **Double upvote**: Creating `/issues/CL-1001/upvotes/{uid}` twice or incrementing `upvotes` by `+5` → `PERMISSION_DENIED`.
8. **Upvote without marker doc**: Updating `/issues/CL-1001.upvotes` from `1` to `2` without creating `/issues/CL-1001/upvotes/{uid}` in the same batch → `PERMISSION_DENIED`.
9. **Resolve without after photo**: Updating `status: 'Resolved'` while `hasAfterPhoto: false` or without `/issues/CL-1001/photos/after` → `PERMISSION_DENIED`.
10. **Client-forged timestamp**: Supplying a past/future `createdAt` or `updatedAt` instead of `serverTimestamp()` → `PERMISSION_DENIED`.
11. **Self-assigned admin**: Writing `/admins/{uid}` from a client SDK → `PERMISSION_DENIED`.
12. **Reading another user's upvote index / unauthorized delete**: Reading `/users/{otherUid}/upvotes` or deleting `/issues/CL-1001` as an anonymous user → `PERMISSION_DENIED`.
