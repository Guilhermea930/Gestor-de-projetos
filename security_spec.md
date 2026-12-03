# MainProject — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Authentication & Email Verification**: Every read/write outside `/test/connection` requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Tenant Isolation**: Every workspace record (`teams`, `projects`, `lists`, `items`, `templates`, `plannings`, `governances`, `activities`, `profiles`, `invites`, `digestConfigs`, `digestLogs`) lives under `/tenants/{tenantId}/...`, carries matching `tenantId`, and verifies active membership via `/tenants/{tenantId}/members/{uid}` (single-doc ops) and `memberUids`/`ownerUid` on `resource.data` (list ops).
3. **PII Isolation**: Emails live strictly in `/users/{uid}/private/account` (`isOwner(uid) || isAdmin()`), `/admins/{uid}`, and `/tenants/{tenantId}/invites/{inviteId}` (restricted to tenant owner/admin or matching verified invitee email). Workspace `/profiles` and `/digestConfigs` contain no email/phone PII.
4. **Role & Structural Governance**:
   - Only SuperAdmin (`isAdmin()`) or tenant `ownerUid` can mutate `/tenants/{tenantId}` rules/quotas.
   - Only `gestor` or `isAdmin()` can create/delete projects, lists, templates, plannings, schedule governances, or modify structural schedule fields (`itemType`, `dueDate`, `startDate`, `parentId`, `blockedByIds`) on `WorkItem`.
   - `operador` and `assistente` cannot elevate their own role or reassign arbitrary tasks.
   - `visualizador` has read-only access to tenant work items.
   - `digestConfigs` allows `gestor` or self-scoped operational users (`recipientUid == request.auth.uid`); `digestLogs` is append-only (`allow update: if false`).
5. **Server Timestamps & Immortality**: `createdAt == request.time` on create; `updatedAt == request.time` on update; `createdAt`, `tenantId`, `ownerUid`, and parent foreign keys (`projectId`, `listId`) are immutable after creation.
6. **Schema & Size Bounds**: Every document enforces strict `keys().hasAll(...)` + `keys().hasOnly(...)`, regex `^[a-zA-Z0-9_\-]+$` on IDs (`<= 128` chars), string `.size()` ceilings, and array `.size()` ceilings (`<= 25` for `memberUids`, bounded lists on attachments/checklist/history).

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated read**: Unauthenticated client attempts `getDoc(/tenants/tenant-alpha/projects/proj-neoconsig)`.
2. **Unverified email write**: Authenticated user with `email_verified: false` attempts to create a `WorkItem`.
3. **Cross-tenant read**: Member of `tenant-beta` attempts to read or list `/tenants/tenant-alpha/projects`.
4. **Privilege escalation (self-admin)**: Non-admin user attempts `setDoc(/admins/{uid}, { uid, email, createdAt })`.
5. **Privilege escalation (self-role upgrade)**: `operador` attempts to update `/tenants/tenant-alpha/members/{uid}` changing `role` from `'operador'` to `'gestor'`.
6. **Shadow / Ghost field injection**: `gestor` sends `{ ..., isVerified: true }` on `WorkItem` update.
7. **ID poisoning**: Client attempts `setDoc(/tenants/tenant-alpha/items/a...1500chars, ...)`.
8. **Timestamp spoofing**: Client passes `createdAt: new Date('2020-01-01')` instead of `request.time` (`serverTimestamp()`).
9. **Immutable owner/tenant tampering**: Client updates a `Project` trying to change `tenantId` or `ownerUid`.
10. **PII cross-user leak**: User A attempts `getDoc(/users/userB/private/account)`.
11. **Viewer mutation**: User with role `visualizador` attempts to update `WorkItem.status` or add `history`.
12. **Blanket list query without tenant scope**: User queries `/tenants` or `/tenants/tenant-alpha/items` without `memberUids` containment (or non-admin attempts unfiltered list).
