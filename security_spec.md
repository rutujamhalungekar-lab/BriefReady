# BriefReady Firestore Security Specification

## 1. Data Invariants
1. **Strict User Profile Ownership**: `/users/{userId}` holds private account metadata (`uid`, `fullName`, `email`, `createdAt`, `updatedAt`) and may ONLY be read (`get`), created, updated, or deleted by the authenticated owner (`request.auth.uid == userId`). Directory listing (`list`) on `/users` is unconditionally denied. Users may update ONLY `fullName`, `email`, and `updatedAt`—never `uid` or `createdAt`.
2. **Strict Project Ownership Isolation**: Every `/projects/{projectId}` document MUST carry `userId == request.auth.uid` on creation and can ONLY be read (`get`, `list`), updated, or deleted by its authenticated owner (`resource.data.userId == request.auth.uid`). Cross-user reads, writes, or unfiltered queries are unconditionally denied.
3. **Immutable Identity & Temporal Integrity**: `id`, `userId`, `uid`, and `createdAt` are immutable once created. `createdAt` (on create) and `updatedAt` (on create and update) MUST equal `request.time`.
4. **Default-Deny Catch-All**: Every undefined collection or document path falls through to `allow read, write: if false;`.

## 2. Adversarial Test Matrix ("Dirty Dozen" Payloads)
1. Unauthenticated read/write to `/projects/{projectId}` -> `PERMISSION_DENIED`.
2. Unauthenticated read/write to `/users/{userId}` -> `PERMISSION_DENIED`.
3. Cross-user `get` by User B on User A's `/projects/proj-a` -> `PERMISSION_DENIED`.
4. Cross-user `get` by User B on User A's `/users/user-a` -> `PERMISSION_DENIED`.
5. Unfiltered or cross-user `list` query on `/projects` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
6. Any user `list` query on `/users` -> `PERMISSION_DENIED`.
7. Creating `/projects/{id}` with forged `userId` belonging to another user -> `PERMISSION_DENIED`.
8. Updating `/projects/{id}` to reassign `userId` or mutate `id`/`createdAt` -> `PERMISSION_DENIED`.
9. Updating `/users/{uid}` with extra/unpermitted fields (shadow update) -> `PERMISSION_DENIED`.
10. Creating `/users/{uid}` or `/projects/{id}` with forged timestamps (`createdAt != request.time`) -> `PERMISSION_DENIED`.
11. Deleting another user's `/projects/{id}` or `/users/{uid}` -> `PERMISSION_DENIED`.
12. Accessing or writing any unknown/removed collection path -> `PERMISSION_DENIED`.
