# Firestore Security Specification

## 1. Data Invariants
1. Every `WeddingPhoto` document belongs to `weddingId == 'main-wedding'`, references a valid `https://res.cloudinary.com/...` URL, and binds `uploaderUid` immutably to the authenticated creator's `request.auth.uid`.
2. Non-admin guests cannot set `featured: true` on photo creation or update, and can only edit (`guestName`, `guestRelation`, `caption`, `moment`, `updatedAt`) or delete their own photo documents.
3. Only verified Couple/Admin users (`studiradinfo@studirad.org` with `email_verified == true` or listed in `/admins/{uid}`) can update `/config/wedding`, toggle `featured` on photos, or update/delete any guest's photo.
4. All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.
5. No PII (emails, phone numbers, home addresses) is stored in `/photos` or `/guests`.
6. Shadow fields, oversized strings, invalid Cloudinary URLs, and spoofed IDs are rejected by `isValid*` schema helpers and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated photo create**: Anonymous request attempting `create /photos/p1`.
2. **Unverified email create**: Authenticated user with `email_verified: false` creating `/photos/p2`.
3. **Identity spoofing**: User A creating `/photos/p3` with `uploaderUid: "user_B"`.
4. **Privilege escalation on create**: Non-admin guest creating `/photos/p4` with `featured: true`.
5. **Shadow field injection**: Creating `/photos/p5` with extra field `isAdminApproved: true`.
6. **Non-Cloudinary URL injection**: Creating `/photos/p6` with `cloudinaryUrl: "https://evil.example.com/x.jpg"`.
7. **Timestamp forgery**: Creating `/photos/p7` with client-supplied `createdAt` not equal to `request.time`.
8. **Cross-owner update**: User B updating User A's photo caption at `/photos/p1`.
9. **Immutable field tampering**: Owner updating `uploaderUid` or `cloudinaryUrl` on `/photos/p1`.
10. **Cross-owner delete**: User B deleting User A's photo `/photos/p1`.
11. **Guest editing wedding config**: Non-admin guest updating `/config/wedding`.
12. **Self-promoted admin**: Non-admin guest writing `/admins/<uid>`.
