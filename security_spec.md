# Firestore Security Specification (`SAYS News Pulse`)

## Phase 0: Data Invariants
1. **Identity & Email Verification**: All Firestore reads and writes require an authenticated Firebase Auth session with `request.auth.token.email_verified == true`.
2. **Path-Bound Ownership**: A user can only read, create, update, or delete `/users/{userId}` when `request.auth.uid == userId` and `uid == request.auth.uid`.
3. **Master Gate for Subcollections**: A document in `/users/{userId}/claimed_stories/{claimId}` cannot be created unless the parent `/users/{userId}` document already exists, and every claim must carry `ownerUid == request.auth.uid`.
4. **No Blanket List / PII Isolation**: `users/{userId}` forbids unauthenticated or cross-user reads (`get` and `list` are owner-only). `claimed_stories` enforces `resource.data.ownerUid == request.auth.uid` on `list` and `get`.
5. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on `create` and remain immutable on `update`; `updatedAt` must equal `request.time` on both `create` and `update`. `uid`, `ownerUid`, and `storyId` are immutable after creation.
6. **Strict Schema & Size Bounds**: Every string field enforces `.size() <= maxLength` matching `firebase-blueprint.json`, arrays (`bullets`, `originalExcerpt`) enforce strict max sizes and element type checks, and shadow/ghost keys are rejected via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## Phase 0: Dirty Dozen Adversarial Payloads
1. **Unauthenticated Write**: Create `/users/u1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email**: Create `/users/u1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-User Profile Read (PII Leak)**: `get` `/users/u2` as `u1` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Profile**: Create `/users/u1` with `uid: "u2"` as `u1` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection on Profile**: Create `/users/u1` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Fake Timestamp on Create**: Create `/users/u1` with client-forged `createdAt` != `request.time` -> `PERMISSION_DENIED`.
7. **Orphaned Subcollection Write (Master Gate Bypass)**: Create `/users/u1/claimed_stories/101` before `/users/u1` exists -> `PERMISSION_DENIED`.
8. **Cross-User Claim Spoofing**: Create `/users/u1/claimed_stories/101` with `ownerUid: "u2"` as `u1` -> `PERMISSION_DENIED`.
9. **Path Variable Poisoning**: Create `/users/u1/claimed_stories/bad$id` or >128-char ID -> `PERMISSION_DENIED`.
10. **Array Exhaustion / Invalid Element Type**: Create claim with `bullets: [123, 456, 789]` or 20 elements -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Update `claimedBy` with a 500-char string or boolean -> `PERMISSION_DENIED`.
12. **Immortal Field Mutation on Update**: Update claim attempting to alter `storyId`, `ownerUid`, or `createdAt` -> `PERMISSION_DENIED`.
