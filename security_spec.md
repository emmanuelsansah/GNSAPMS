# GNSAPMS Security Specification (Phase 0)

## 1. Data Invariants

1. Users cannot escalate their own `role`, `status`, `regionId`, `districtId`, or `schoolId`.
2. Only the verified bootstrapped Super Administrator (`emmanuelsansah020@gmail.com` with `email_verified == true`) or a Firestore-verified `super_admin` can provision government oversight accounts (`minister`, `ges_hq`, `regional_director`, `district_director`).
3. Regional Directors can ONLY read records where `resource.data.regionId == userProfile.regionId`.
4. District Directors can ONLY read records where `resource.data.districtId == userProfile.districtId`.
5. School users (Headteacher, Class Teacher, Subject Teacher) can ONLY access records belonging to their assigned `schoolId`.
6. Parents can ONLY read student records where `resource.data.linkedParentUid == request.auth.uid` and published report cards for their linked children.
7. Students can ONLY read their own student profile and published report cards where `resource.data.studentUid == request.auth.uid`.
8. Audit logs (`auditLogs`) are strictly append-only; no client can update or delete them.
9. Public report verification (`reportVerifications/{refCode}`) supports exact `get` only (no `list`) and exposes zero full student PII.
10. Marks follow `draft -> submitted -> under_review -> approved -> locked`; locked marks cannot be modified except by authorized reopening (`super_admin` or `headteacher`).
11. All document IDs are validated against `^[a-zA-Z0-9_\-]+$` and bounded to `<= 128` chars.
12. All write operations enforce `request.auth.token.email_verified == true` and strict field allowlists/type checks.

## 2. Adversarial Payloads ("Dirty Dozen")

1. **Self-promotion**: `{ uid: "u1", role: "super_admin", status: "active" }` on `/users/u1` create -> DENIED.
2. **Unverified admin spoof**: Token with `email: "emmanuelsansah020@gmail.com", email_verified: false` -> DENIED.
3. **Cross-region read**: Ashanti Regional Director reading `/schools/accra_sch_01` (`regionId: "greater-accra"`) -> DENIED.
4. **Cross-district read**: Kumasi District Director listing `/students` without matching `districtId` -> DENIED.
5. **Cross-school mark write**: Teacher in School A writing mark with `schoolId: "school_b"` -> DENIED.
6. **Parent snooping**: Parent reading `/students/other_child` (`linkedParentUid != auth.uid`) -> DENIED.
7. **ID poisoning**: Document ID of 500+ chars or containing spaces/`$` -> DENIED.
8. **Out-of-range mark**: `{ classScore: -5, examScore: 150 }` -> DENIED.
9. **Audit tampering**: Deleting or updating `/auditLogs/log_1` -> DENIED.
10. **Verification scraping**: `list` query on `/reportVerifications` -> DENIED.
11. **Locked mark overwrite**: Teacher updating `/marks/m1` where existing `status == "locked"` -> DENIED.
12. **Shadow field injection**: Adding `isVerified: true` on `/users/u1` update -> DENIED.
