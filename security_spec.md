# Samajh Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership**: Every `/users/{userId}`, `/users/{userId}/documents/{docId}`, and `/users/{userId}/deadlines/{deadlineId}` belongs strictly to the authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **PII Isolation**: User profile records (`/users/{userId}`) containing `email` and `displayName` are readable and writable only by the owner. No public or cross-user read/list access exists anywhere.
3. **Referential Integrity**: A `DeadlineReminder` cannot be created unless its referenced `documentId` exists under `/users/{userId}/documents/{documentId}` and is owned by `request.auth.uid`.
4. **Immutable Ownership & Creation Time**: `ownerId`, `uid`, `documentId`, and `createdAt` cannot be modified after creation.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Volumetric & Schema Bounds**: All strings, arrays, and `thumbnailDataUrl` respect the `maxLength` and `MAX_ARRAY_ITEMS` limits from `firebase-blueprint.json` to prevent resource exhaustion and shadow-field injection.
7. **Category Whitelist**: Only `'traffic_challan'`, `'bank_notice'`, `'school_fee'`, and `'government_tax'` are permitted in persisted records.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `request.auth == null` attempting to get/create a document -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `request.auth.token.email_verified == false` attempting to create a user profile or document -> `PERMISSION_DENIED`.
3. **Cross-Tenant Ownership Spoof**: User A (`uid: "userA"`) writing to `/users/userB/documents/doc1` or setting `ownerId: "userB"` inside `/users/userA/documents/doc1` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection ("Ghost Field")**: Valid payload plus unexpected key `isAdmin: true` or `verifiedByStaff: true` -> `PERMISSION_DENIED` (`hasOnly` rejection).
5. **Missing Required Field**: Document payload missing `urduExplanation` or `createdAt` -> `PERMISSION_DENIED` (`hasAll` rejection).
6. **Unsupported Category Injection**: Document payload with `category: "unsupported"` or `"lottery_win"` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Document ID > 128 chars or containing invalid characters (`"../../etc/passwd"` or `"doc$1"`) -> `PERMISSION_DENIED` (`isValidId` rejection).
8. **Denial-of-Wallet String Bloat**: `urduHeadline` > 500 chars or `thumbnailDataUrl` > 350,000 chars -> `PERMISSION_DENIED`.
9. **Array Overflow**: `amounts` or `dates` array containing > 30 items -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering on Update**: Updating `ownerId` or `createdAt` or `documentId` -> `PERMISSION_DENIED`.
11. **Client Timestamp Forgery**: Creating/updating a record with backdated `createdAt` / `updatedAt != request.time` -> `PERMISSION_DENIED`.
12. **Orphaned Deadline Creation**: Creating a deadline referencing a non-existent `documentId` -> `PERMISSION_DENIED` (`exists()` check).
