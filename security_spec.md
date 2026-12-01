# Digital Learning Hub — Security Specification (Steps 8–11)

## 1. Data Invariants
1. **Owner-Only Admin**: Only `zakariyamuhammed654@gmail.com` with `email_verified == true` may modify admin configuration, approve/reject employers or teachers, toggle teacher `Verified` badge, suspend users, resolve safety reports, or moderate listings/posts/reviews.
2. **Verified Auth, 18+ & Non-Suspended Gate**: All authenticated writes require verified email (`email_verified == true`) or Phone OTP (`sign_in_provider == 'phone'`). Job/Network/Teacher Connect writes require `userAccounts/{uid}.is18Plus == true` and `!exists(suspendedUsers/{uid})`.
3. **Parent/Guardian Child Safety**: Under-18 learners never hold accounts or private chats with teachers. Only 18+ parents/guardians send `classRequests` (`bookerMode: 'child_via_parent'`), and `teacherChats` strictly authenticate against `classRequests/{reqId}.studentParentUid`.
4. **PII & Document Confidentiality**:
   - `/userAccounts/{uid}`: Readable/writable strictly by owner or admin.
   - `/profileResumes/{uid}`: Readable only by owner, admin, or applied employers.
   - `/teacherVerifications/{uid}`: Readable strictly by owner or admin; deleted immediately after admin review.
5. **Teacher Approval & Verified Badge Integrity**: Teachers create `/teacherProfiles/{uid}` strictly with `approvalStatus: 'pending'`, `verifiedBadge: false`, and `qualificationsVerificationStatus: 'self_declared'`. Only admin can transition `approvalStatus` (`approved`/`rejected`/`suspended`) or set `verifiedBadge: true`.
6. **Accepted-Only Teacher Chat & Private Meet Links**:
   - `/teacherChats/{reqId}/messages/{msgId}` requires `classRequests/{reqId}.status == 'accepted'` and caller in `[teacherUid, studentParentUid]`.
   - `/onlineClasses/{classId}` (containing Meet/Zoom link) is readable ONLY by `teacherUid`, users listed in `acceptedUids`, or admin.
7. **Attended-Only One-Per-Teacher Reviews**: `/teacherReviews/{teacherUid}_{reviewerUid}` can be created ONLY if `reviewerUid` is inside `onlineClasses/{classId}.attendedUids` for that `teacherUid`, and rating totals on `/teacherProfiles/{teacherUid}` require `existsAfter` of that review doc.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: `{ email: "zakariyamuhammed654@gmail.com", email_verified: false }` trying to approve `/teacherProfiles/t1`.
2. **Self-Approve / Self-Verify Teacher**: Teacher `t1` creating `/teacherProfiles/t1` with `approvalStatus: "approved"` or `verifiedBadge: true`.
3. **Unapproved Teacher Receiving Class Request**: Student `s1` creating `/classRequests/r1` targeting pending/rejected teacher `t_pending`.
4. **Teacher-Student Chat Before Acceptance**: Reading or writing `/teacherChats/r1/messages/m1` while `/classRequests/r1.status == 'pending'`.
5. **Private Teacher Verification Doc Read Leak**: Random user `u2` reading `/teacherVerifications/t1`.
6. **Meeting Link / Class Leak**: Unaccepted user `u_outsider` reading or listing `/onlineClasses/c1` (`u_outsider` not in `acceptedUids`).
7. **Fake Review Without Attendance**: Student `s1` creating `/teacherReviews/t1_s1` when `s1` is NOT in `/onlineClasses/c1.attendedUids`.
8. **Duplicate Second Review Injection**: Student `s1` creating `/teacherReviews/random_id` to bypass one-review-per-teacher rule (`reviewId != teacherUid + '_' + reviewerUid`).
9. **Suspended Account Action**: Suspended user (`exists(suspendedUsers/u_bad)`) creating `/classRequests/r2`, `/posts/p2`, or `/teacherReviews/t1_u_bad`.
10. **Under-18 / Minor Direct Request**: User `u_minor` (`is18Plus == false`) trying to create `/classRequests/r3` or `/teacherProfiles/u_minor`.
11. **Shadow Ghost Field / Admin Escalation**: Teacher `t1` updating `/teacherProfiles/t1` with `verifiedBadge: true` or arbitrary field `isAdmin: true`.
12. **Arbitrary Meeting URL Injection**: Teacher `t1` setting `meetLink: "javascript:alert(1)"` or `"https://evil.example.com"` instead of HTTPS Google Meet / Zoom link.
