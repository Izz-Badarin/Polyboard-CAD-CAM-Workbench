# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. Every document under `/users/{userId}` belongs strictly to the verified Firebase user whose `request.auth.uid == userId`.
2. Every project under `/users/{userId}/projects/{projectId}` must exist under a valid user profile (`exists(/databases/$(database)/documents/users/$(userId))`) and declare `ownerUid == request.auth.uid`.
3. Every cabinet and shop-label under `/users/{userId}/projects/{projectId}/...` must reference the exact parent `projectId`, verify parent project existence (`exists(...)`), and enforce `ownerUid == request.auth.uid`.
4. All IDs (`userId`, `projectId`, `cabinetId`, `labelId`) must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
5. `createdAt` and `ownerUid` are immutable after creation; timestamps must equal `request.time`.
6. Once a project enters `manufacturing` status, structural dimension edits are locked unless explicitly unlocked or updated via approved workflow fields.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read or write on `/users/{uid}/projects/{pid}`.
2. Cross-tenant read/list on another user's `/users/{otherUid}/projects`.
3. Unverified email write (`request.auth.token.email_verified == false`).
4. Identity spoofing on create (`ownerUid != request.auth.uid`).
5. Shadow/ghost field injection (`isAdmin: true` or extra undeclared key).
6. Oversized string DoS (`name` > 120 chars or `notes` > 2000 chars).
7. ID poisoning (`projectId` containing `/` or > 128 chars).
8. Client-forged timestamp (`createdAt != request.time` or `updatedAt != request.time`).
9. Orphaned cabinet create when parent `/users/{uid}/projects/{pid}` does not exist.
10. Cabinet `projectId` mismatch with path parameter `{projectId}`.
11. Immutable `ownerUid` or `createdAt` mutation on update.
12. Invalid enum status (`status: "hacked"`) or negative/out-of-range cabinet dimensions (`width <= 0` or `width > 10000`).
