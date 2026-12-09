# MainProject — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Authentication & Email Verification**: Every read/write outside `/test/connection` requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Tenant Isolation**: Every workspace record (`teams`, `projects`, `lists`, `items`, `templates`, `plannings`, `governances`, `activities`, `profiles`, `invites`, `digestConfigs`, `digestLogs`, `personalDemands`) lives under `/tenants/{tenantId}/...`, carries matching `tenantId`, and verifies active membership via `/tenants/{tenantId}/members/{uid}` (single-doc ops) and `memberUids`/`ownerUid`/`gestorUids` on `resource.data` (list ops). Invite list lookups match lowercased auth token email (`existing().email == request.auth.token.email.lower() || existing().email == request.auth.token.email`) without transforming `resource.data.email`.
3. **PII Isolation**: Emails live strictly in `/users/{uid}/private/account` (`isOwner(uid) || isAdmin()`), `/admins/{uid}`, and `/tenants/{tenantId}/invites/{inviteId}` (restricted to tenant owner/gestor/admin or matching verified invitee email). Workspace `/profiles` and `/digestConfigs` contain no email/phone PII.
4. **Role & Project Responsibility Governance**:
   - Only SuperAdmin (`isAdmin()`) or tenant `ownerUid` can mutate `/tenants/{tenantId}` rules/quotas.
   - Only `gestor` or `isAdmin()` can create/update/delete `teams`, `projects` (including `memberIds`, `associatedUids`, `responsibleOperatorIds`, and `responsibleUids`), delete `templates`, or manage user profiles/invites/roles. Both active `gestor` and `operador` (`isTenantTemplateCreator`) can create and update `templates` (with `id`, `tenantId`, `ownerUid`, `createdBy`, and `createdAt` immutable). Active non-inactive members may strictly self-bind their own `uid` and `status: 'ativo'` on their invite-verified `profiles/{profileId}` (`affectedKeys().hasOnly(['uid', 'status', 'updatedAt'])`, zero role/name changes).
   - `TenantMember` (`/tenants/{tenantId}/members/{uid}`) stores an optional invite-verified `profileId` (`incoming().profileId == invite.profileId` on self-create/self-update) so project responsibility stays synchronized with the directory profile even before a Gestor re-saves `responsibleUids`.
   - Project-scoped schedule & list management (`lists` create/update, `plannings` create/update, `governances` create/update, and `WorkItem` create/delete/structural & assignee updates via Tier 1b) is granted ONLY to `gestor` / `isAdmin()` OR an active `operador` verified by `isProjectResponsibleOperator(tenantId, projectId)` (`request.auth.uid in project.responsibleUids` OR verified `members/{uid}.profileId` present in both `project.memberIds` and `project.responsibleOperatorIds`).
   - Linked-only `operador` (in `memberIds`/`associatedUids` but NOT responsible) and `assistente` are restricted to Tier 2b operational execution fields (`description`, `checklist`, `breakdownEnabled`, `breakdownItems`, `priority`, `status`, `completed`, `completedDate`, `attachments`, `timeLogs`, `history`, `updatedAt`) and cannot create/delete items, edit schedules/dates/weights/dependencies, or reassign tasks.
   - `visualizador` has read-only access to tenant work items and cannot create `personalDemands`.
   - `digestConfigs` allows `gestor` or self-scoped operational users (`recipientUid == request.auth.uid`); `digestLogs` is append-only (`allow update: if false`).
   - `personalDemands` are owner-isolated (`ownerUid == request.auth.uid`) for non-viewer operational roles and readable by tenant `gestor` via `gestorUids`.
5. **Server Timestamps & Immortality**: `createdAt == request.time` on create; `updatedAt == request.time` on update; `createdAt`, `tenantId`, `ownerUid`, and parent foreign keys (`projectId`) are immutable after creation.
6. **Schema & Size Bounds**: Every document enforces strict `keys().hasAll(...)` + `keys().hasOnly(...)`, regex `^[a-zA-Z0-9_\-]+$` on IDs (`<= 128` chars), string `.size()` ceilings, and array `.size()` ceilings (`<= 25` for `memberUids`, `associatedUids`, `responsibleOperatorIds`, `responsibleUids`, `gestorUids`; bounded lists on attachments/checklist/history).

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated read**: Unauthenticated client attempts `getDoc(/tenants/tenant-alpha/projects/proj-neoconsig)`.
2. **Unverified email write**: Authenticated user with `email_verified: false` attempts to create a `WorkItem`.
3. **Cross-tenant read**: Member of `tenant-beta` attempts to read or list `/tenants/tenant-alpha/projects`.
4. **Privilege escalation (self-admin)**: Non-admin user attempts `setDoc(/admins/{uid}, { uid, email, createdAt })`.
5. **Privilege escalation (self-role upgrade)**: `operador` attempts to update `/tenants/tenant-alpha/members/{uid}` changing `role` from `'operador'` to `'gestor'`, or attempts to add themselves to `Project.responsibleUids` / `Project.responsibleOperatorIds`.
6. **Shadow / Ghost field injection**: `gestor` sends `{ ..., isVerified: true }` on `WorkItem` or `Project` update.
7. **ID poisoning**: Client attempts `setDoc(/tenants/tenant-alpha/items/a...1500chars, ...)`.
8. **Timestamp spoofing**: Client passes `createdAt: new Date('2020-01-01')` instead of `request.time` (`serverTimestamp()`).
9. **Immutable owner/tenant tampering**: Client updates a `Project` trying to change `tenantId` or `ownerUid`.
10. **PII cross-user leak**: User A attempts `getDoc(/users/userB/private/account)`.
11. **Viewer or linked-only operator structural mutation**: `visualizador` attempts to update `WorkItem.status`, or a linked-only `operador` (not in `responsibleUids`) attempts to create a `WorkItem`, edit `dueDate`/`assigneeId`, or edit `ProjectPlanning`.
12. **Blanket list query without tenant scope**: User queries `/tenants` or `/tenants/tenant-alpha/items` without `memberUids` containment (or non-admin attempts unfiltered list).
