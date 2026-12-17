import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
) as {
  entities: Record<string, { properties: Record<string, { maxLength?: number; pattern?: string }> }>;
  firestore: Record<string, unknown>;
};

const rulesText = fs.readFileSync(
  path.resolve(process.cwd(), 'firestore.rules'),
  'utf8'
);

test('firestore.rules starts with Global Safety Net default-deny rule and rules_version 2', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(
    rulesText,
    /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/
  );
});

test('every collection in firebase-blueprint.json has a matching rules block and validation helper', () => {
  const requiredMatches = [
    'match /admins/{adminUid}',
    'match /users/{userUid}/private/{docId}',
    'match /tenants/{tenantId}',
    'match /members/{memberUid}',
    'match /profiles/{profileId}',
    'match /invites/{inviteId}',
    'match /teams/{teamId}',
    'match /projects/{projectId}',
    'match /lists/{listId}',
    'match /items/{itemId}',
    'match /templates/{templateId}',
    'match /plannings/{projectId}',
    'match /governances/{projectId}',
    'match /activities/{activityId}',
    'match /digestConfigs/{configId}',
    'match /digestLogs/{logId}',
    'match /personalDemands/{demandId}',
  ];

  for (const m of requiredMatches) {
    assert.ok(rulesText.includes(m), `Missing rules block: ${m}`);
  }
  assert.ok(Object.keys(blueprint.firestore).length >= requiredMatches.length);
});

test('Dirty Dozen invariants: email_verified, no blanket list reads, no get() in list, server timestamps, PII isolation', () => {
  // 1 & 2: Auth + email verification enforced
  assert.match(rulesText, /function isVerified\(\)\s*\{\s*return request\.auth\.token\.email_verified == true;\s*\}/);

  // 3 & 12: No blanket allow list/read: if isSignedIn();
  assert.equal(/allow\s+(read|list)\s*:\s*if\s+isSignedIn\(\)\s*;/.test(rulesText), false);
  assert.equal(/allow\s+(read|list)\s*:\s*if\s+isAuthed\(\)\s*;/.test(rulesText), false);

  // 4 & 5: Privilege escalation guards on admins and members
  assert.match(rulesText, /match \/admins\/\{adminUid\}[\s\S]*isBootstrappedAdmin\(\)/);
  assert.match(rulesText, /incoming\(\)\.role == existing\(\)\.role/);

  // 6 & 7: Strict keys & ID regex poisoning guard
  assert.match(rulesText, /id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.ok(rulesText.includes('let keys = data.keys();') && rulesText.includes('keys.hasOnly('));

  // 8: Server timestamps enforced via request.time
  assert.ok(rulesText.includes('incoming().createdAt == request.time'));
  assert.ok(rulesText.includes('incoming().updatedAt == request.time'));
  assert.ok(rulesText.includes('incoming().createdAt == existing().createdAt'));

  // 10: PII isolation on private user account & invites
  assert.match(rulesText, /match \/users\/\{userUid\}\/private\/\{docId\}[\s\S]*isOwner\(userUid\)/);

  // Schema synchronicity with blueprint maxLength constants
  assert.equal(blueprint.entities.WorkItem.properties.name.maxLength, 240);
  assert.ok(rulesText.includes('data.name.size() <= 240'));
  assert.equal(blueprint.entities.WorkItem.properties.description.maxLength, 4000);
  assert.ok(rulesText.includes('data.description.size() <= 4000'));
});

test('members self-repair allows aceito invite matching acceptedUid or verified email owner and Tier 2b restricts to operational fields', () => {
  const selfSyncFn = rulesText.match(/function matchesInviteeRecord[\s\S]*?function memberMatchesProfile/)?.[0] ?? '';
  assert.ok(selfSyncFn.includes("status == 'aceito'"));
  assert.ok(selfSyncFn.includes('acceptedUid == request.auth.uid'));
  assert.ok(selfSyncFn.includes('request.auth.token.email.lower()'));

  const membersBlockMatch = rulesText.match(/match \/members\/\{memberUid\}[\s\S]*?match \/profiles\/\{profileId\}/);
  assert.ok(membersBlockMatch, 'Expected members block');
  const membersBlock = membersBlockMatch[0];
  assert.ok(membersBlock.includes('canSelfSyncMemberFromInvite(tenantId, memberUid, incoming())'));
  assert.ok(membersBlock.includes("'inviteId'"));

  const invitesBlockMatch = rulesText.match(/match \/invites\/\{inviteId\}[\s\S]*?match \/teams\/\{teamId\}/);
  assert.ok(invitesBlockMatch, 'Expected invites block');
  assert.ok(invitesBlockMatch[0].includes('existing().acceptedUid != request.auth.uid'));

  const schedLockMatch = rulesText.match(/function isWorkItemScheduleUnchanged[\s\S]*?function isValidWorkItemUpdateForMember/);
  assert.ok(schedLockMatch, 'Expected isWorkItemScheduleUnchanged helper');
  const schedLock = schedLockMatch[0];
  for (const locked of ['listId', 'parentId', 'itemType', 'name', 'weight', 'startDate', 'dueDate', 'assigneeId', 'order', 'blockedByIds', 'dependencies', 'memberUids']) {
    assert.ok(schedLock.includes(locked), `Tier 2b schedule lock must protect ${locked}`);
  }
  for (const operational of ['description', 'checklist', 'breakdownEnabled', 'breakdownItems', 'priority', 'status', 'completed', 'completedDate', 'attachments', 'timeLogs', 'history', 'updatedAt']) {
    assert.equal(schedLock.includes(operational), false, `Tier 2b schedule lock must allow operational field ${operational}`);
  }

  const updateHelper = rulesText.match(/function isValidWorkItemUpdateForMember[\s\S]*?\/\/ =+/)?.[0] ?? '';
  assert.ok(updateHelper.includes('// Tier 1:'), 'Expected Tier 1 Gestor branch');
  assert.ok(updateHelper.includes('// Tier 1b:'), 'Expected Tier 1b responsible operator branch');
  assert.ok(updateHelper.includes('// Tier 2b:'), 'Expected Tier 2b operational branch');
  assert.ok(
    updateHelper.includes('isProjectResponsibleForMember(m, tenantId, oldData.projectId)'),
    'Tier 1b must reuse pre-loaded member doc via isProjectResponsibleForMember'
  );
  assert.ok(
    updateHelper.includes("m.role in ['gestor', 'operador', 'assistente'] && isWorkItemScheduleUnchanged(newData, oldData)"),
    'Tier 2b must lock schedule fields for operational updates across gestor, operador, and assistente'
  );
  assert.ok(
    updateHelper.indexOf('// Tier 2b:') < updateHelper.indexOf('// Tier 1b:'),
    'Tier 2b operational fast-path must evaluate before Tier 1b to avoid unnecessary project get() and stay within Firestore expression limits'
  );
  assert.ok(updateHelper.includes('let memberPath ='), 'canUpdateWorkItem must cache memberPath via let for single get()');

  const itemsMatch = rulesText.match(/match \/items\/\{itemId\}[\s\S]*?match \/templates\/\{templateId\}/);
  assert.ok(itemsMatch, 'Expected items block');
  const itemsBlock = itemsMatch[0];
  assert.ok(itemsBlock.includes('isValidWorkItem(incoming(), tenantId, itemId)'));
  assert.ok(itemsBlock.includes('isValidWorkItemOperational(request.resource.data)'));
  assert.ok(itemsBlock.includes('canUpdateWorkItem(tenantId, request.resource.data, resource.data)'));
  assert.ok(itemsBlock.includes('isGestorOrResponsibleOperator(tenantId, incoming().projectId)'));
});

test('projects update allows gestor to reassign teamId to an existing team and edit memberIds, associatedUids, responsibleOperatorIds, and responsibleUids', () => {
  const validProjectFn = rulesText.match(/function isValidProject[\s\S]*?function isValidTaskList/)?.[0] ?? '';
  assert.ok(validProjectFn.includes("'responsibleOperatorIds'"), 'isValidProject must allow responsibleOperatorIds');
  assert.ok(validProjectFn.includes("'responsibleUids'"), 'isValidProject must allow responsibleUids');

  const projectsBlockMatch = rulesText.match(/match \/projects\/\{projectId\}[\s\S]*?match \/lists\/\{listId\}/);
  assert.ok(projectsBlockMatch, 'Expected projects block');
  const projectsBlock = projectsBlockMatch[0];
  assert.ok(projectsBlock.includes("'teamId'"), 'projects update must allow teamId');
  assert.ok(projectsBlock.includes("'memberIds'"), 'projects update must allow memberIds');
  assert.ok(projectsBlock.includes("'associatedUids'"), 'projects update must allow associatedUids');
  assert.ok(projectsBlock.includes("'responsibleOperatorIds'"), 'projects update must allow responsibleOperatorIds');
  assert.ok(projectsBlock.includes("'responsibleUids'"), 'projects update must allow responsibleUids');
  assert.ok(
    projectsBlock.includes('exists(/databases/$(database)/documents/tenants/$(tenantId)/teams/$(incoming().teamId))'),
    'projects update must verify target teamId exists in the same tenant'
  );
  assert.ok(projectsBlock.includes('allow delete: if isValidId(tenantId) && isValidId(projectId) && isTenantGestor(tenantId);'));
});

test('isBootstrappedAdmin and invites list match lowercased auth token email without transforming resource.data.email', () => {
  const adminFn = rulesText.match(/function isBootstrappedAdmin\(\)[\s\S]*?function isAdmin/)?.[0] ?? '';
  assert.ok(
    adminFn.includes("request.auth.token.email.lower() == 'guilhermeacosta.pf@gmail.com'"),
    'isBootstrappedAdmin must compare lowercased auth token email'
  );

  const cgInvitesBlock = rulesText.match(/match \/\{path=\*\*\}\/invites\/\{inviteId\}[\s\S]*?match \/tenants\/\{tenantId\}/)?.[0] ?? '';
  assert.ok(
    cgInvitesBlock.includes('existing().email == request.auth.token.email.lower()'),
    'collectionGroup invites list must match request.auth.token.email.lower()'
  );
  assert.equal(
    /allow list:[^\n]*existing\(\)\.email\.lower\(\)/.test(rulesText),
    false,
    'allow list must never call .lower() on resource.data.email (breaks Firestore query planner)'
  );

  const tenantInvitesBlock = rulesText.match(/match \/invites\/\{inviteId\}[\s\S]*?match \/teams\/\{teamId\}/)?.[0] ?? '';
  assert.ok(
    tenantInvitesBlock.includes('existing().email == request.auth.token.email.lower()'),
    'tenant invites list must match request.auth.token.email.lower()'
  );
});

test('isValidWorkItem treats blockedByIds safely for legacy docs and supports encerrado status', () => {
  const fnMatch = rulesText.match(/function isValidWorkItem[\s\S]*?function isValidListTemplate/);
  assert.ok(fnMatch, 'Expected isValidWorkItem helper');
  assert.ok(fnMatch[0].includes("isOptStrList(data, 'blockedByIds', 30)"));
  assert.ok(fnMatch[0].includes("'encerrado'"));
  assert.ok(fnMatch[0].includes('let keys = data.keys();'), 'isValidWorkItem must cache data.keys() via let');
});

test('lists, plannings, and governances rules support versioned flag and project-responsible operator editing', () => {
  const listsBlock = rulesText.match(/match \/lists\/\{listId\}[\s\S]*?match \/items\/\{itemId\}/)?.[0] ?? '';
  assert.ok(listsBlock.includes("'versioned'"), 'lists update must allow versioned');
  assert.ok(listsBlock.includes('isGestorOrResponsibleOperator'), 'lists must allow gestor or project-responsible operator');

  const planningsBlock = rulesText.match(/match \/plannings\/\{projectId\}[\s\S]*?match \/governances\/\{projectId\}/)?.[0] ?? '';
  assert.ok(planningsBlock.includes("'restricoes'"));
  assert.ok(planningsBlock.includes("'comunicacao'"));
  assert.ok(planningsBlock.includes("'qualidade'"));
  assert.ok(planningsBlock.includes("'reportReminderEnabled'"));
  assert.ok(planningsBlock.includes('isGestorOrResponsibleOperator'), 'plannings must allow gestor or project-responsible operator');

  const govBlock = rulesText.match(/match \/governances\/\{projectId\}[\s\S]*?match \/activities\/\{activityId\}/)?.[0] ?? '';
  assert.ok(govBlock.includes('isGestorOrResponsibleOperator'), 'governances must allow gestor or project-responsible operator');
  assert.equal(rulesText.includes('isProjectAssociatedOperator'), false, 'Legacy isProjectAssociatedOperator helper must be fully replaced');
});

test('digestConfigs and digestLogs enforce non-PII schema, self-scoped operational writes, anti-IDOR ownership, and append-only logs', () => {
  const configsBlock = rulesText.match(/match \/digestConfigs\/\{configId\}[\s\S]*?match \/digestLogs\/\{logId\}/)?.[0] ?? '';
  assert.ok(configsBlock.includes('isValidDailyDigestConfig'), 'digestConfigs must invoke isValidDailyDigestConfig');
  assert.ok(configsBlock.includes('incoming().recipientUid == request.auth.uid'), 'non-gestor create/update must bind recipientUid to caller');
  assert.ok(configsBlock.includes('canSelfBindProfileUid(tenantId, existing().profileId)'), 'non-gestor update must verify profile ownership when claiming null recipientUid');
  assert.equal(configsBlock.includes('existing().recipientUid == request.auth.uid || incoming().recipientUid == request.auth.uid'), false, 'digestConfigs update must not allow arbitrary recipientUid hijacking');
  assert.equal(configsBlock.includes("'email'"), false, 'digestConfigs must not store PII email');

  const logsBlock = rulesText.match(/match \/digestLogs\/\{logId\}[\s\S]*$/)?.[0] ?? '';
  assert.ok(logsBlock.includes('isValidDailyDigestLog'), 'digestLogs must invoke isValidDailyDigestLog');
  assert.ok(logsBlock.includes('allow update: if false;'), 'digestLogs must be append-only');
});

test('inativo user status is validated and suspended/inactive accounts cannot self-reactivate', () => {
  assert.ok(rulesText.includes("data.status in ['ativo', 'convidado', 'inativo']"));
  assert.ok(rulesText.includes("data.status in ['pendente', 'aceito', 'inativo']"));

  const membersUpdateBlock = rulesText.match(/match \/members\/\{memberUid\}[\s\S]*?allow update:[\s\S]*?allow delete:/)?.[0] ?? '';
  assert.ok(membersUpdateBlock.includes("existing().status == 'ativo'"), 'Suspended members must not self-reactivate');

  const invitesUpdateBlock = rulesText.match(/match \/invites\/\{inviteId\}[\s\S]*?allow update:[\s\S]*?allow delete:/)?.[0] ?? '';
  assert.ok(invitesUpdateBlock.includes("existing().status in ['pendente', 'aceito']"), 'Inactive invites must not be self-accepted');
});

test('Tier 2b allows completedDate and activity breakdown while lists and items validate listType, weight, and typed dependencies', () => {
  const schedLockMatch = rulesText.match(/function isWorkItemScheduleUnchanged[\s\S]*?function isValidWorkItemUpdateForMember/);
  assert.ok(schedLockMatch, 'Expected isWorkItemScheduleUnchanged helper');
  const schedLock = schedLockMatch[0];
  for (const field of ['completedDate', 'breakdownEnabled', 'breakdownItems']) {
    assert.equal(schedLock.includes(field), false, `Tier 2b must allow operational field ${field}`);
  }

  assert.ok(rulesText.includes("data.listType in ['cronograma', 'tarefas_adicionais', 'acoes_extras']"));
  assert.ok(rulesText.includes('isOptWeight(data)'));
  assert.ok(rulesText.includes("isOptMapList(data, 'dependencies', 30)"));
});

test('personalDemands rules enforce ownerUid isolation, gestor read/backfill, and non-viewer creation', () => {
  const pdBlock = rulesText.match(/match \/personalDemands\/\{demandId\}[\s\S]*$/)?.[0] ?? '';
  assert.ok(pdBlock.includes('isValidPersonalDemand'), 'personalDemands must invoke isValidPersonalDemand');
  assert.ok(pdBlock.includes('incoming().ownerUid == request.auth.uid'), 'personalDemands create must bind ownerUid');
  assert.ok(pdBlock.includes('isTenantOperationalWriter(tenantId)'), 'personalDemands must restrict creation to operational roles (excluding visualizador)');
  assert.ok(pdBlock.includes('request.auth.uid in existing().gestorUids'), 'personalDemands list must scope gestor reads via gestorUids without get()');
});

test('TenantMember.profileId, authoritative profile role sync, verified self-UID binding, and dual responsible operator matching are enforced safely', () => {
  assert.ok(blueprint.entities.TenantMember.properties.profileId, 'TenantMember blueprint must define optional profileId');

  const validMemberFn = rulesText.match(/function isValidTenantMember[\s\S]*?function isValidTenantProfile/)?.[0] ?? '';
  assert.ok(validMemberFn.includes("'profileId'"), 'isValidTenantMember must allowlist profileId');
  assert.ok(validMemberFn.includes("isOptId(data, 'profileId')"));

  const respFn = rulesText.match(/function matchesProjectResponsible[\s\S]*?function isActiveProfileRoleMatch/)?.[0] ?? '';
  assert.ok(respFn.includes('responsibleUids'), 'matchesProjectResponsible must check responsibleUids');
  assert.ok(respFn.includes('responsibleOperatorIds'), 'matchesProjectResponsible must also match verified member profileId against responsibleOperatorIds');
  assert.ok(respFn.includes('memberIds'), 'matchesProjectResponsible profileId match must require membership in project.memberIds');

  const inviteeHelper = rulesText.match(/function matchesInviteeRecord[\s\S]*?function memberMatchesProfile/)?.[0] ?? '';
  assert.ok(inviteeHelper.includes('isActiveProfileRoleMatch(get(profPath).data, newData.role)'), 'members self-create/self-update must validate authoritative profile role');
  assert.ok(inviteeHelper.includes('newData.profileId == inv.profileId'), 'members self-create/self-update must bind profileId to verified invite.profileId');

  const profilesBlock = rulesText.match(/match \/profiles\/\{profileId\}[\s\S]*?match \/invites\/\{inviteId\}/)?.[0] ?? '';
  assert.ok(profilesBlock.includes("affectedKeys().hasOnly(['uid', 'status', 'updatedAt'])"), 'profiles self-UID binding must strictly allowlist uid, status, updatedAt');
  assert.ok(profilesBlock.includes("existing().status != 'inativo'"), 'profiles self-UID binding must block inactive profiles');
  assert.ok(profilesBlock.includes('incoming().uid == request.auth.uid'), 'profiles self-UID binding must bind uid strictly to caller');
  assert.ok(profilesBlock.includes('canSelfBindProfileUid(tenantId, profileId)'));
});

test('WorkItem update rules avoid Map.diff() evaluations and excessive member/project lookups', () => {
  const itemsMatch = rulesText.match(/match \/items\/\{itemId\}[\s\S]*?match \/templates\/\{templateId\}/)?.[0] ?? '';
  assert.equal(itemsMatch.includes('.diff('), false, 'items match block must not call expensive Map.diff() on 29-field WorkItem docs');

  const updateHelpers = rulesText.match(/function isWorkItemScheduleUnchanged[\s\S]*?\/\/ =+/)?.[0] ?? '';
  assert.equal(updateHelpers.includes('.diff('), false, 'WorkItem update helpers must not call expensive Map.diff()');
  assert.ok(updateHelpers.includes('let memberPath ='), 'canUpdateWorkItem must cache memberPath via let for single member get()');

  const gestorRespFn = rulesText.match(/function hasGestorOrResponsibleMember[\s\S]*?function isActiveProfileRoleMatch/)?.[0] ?? '';
  assert.ok(gestorRespFn.includes('let memberPath ='), 'hasGestorOrResponsibleMember must cache memberPath via let for single get()');
});

test('templates rules allow active operadores and gestores to create and update templates while restricting delete to gestor', () => {
  const creatorFn = rulesText.match(/function isTenantTemplateCreator[\s\S]*?function isTenantOperationalWriter/)?.[0] ?? '';
  assert.ok(
    creatorFn.includes("hasTenantRoleIn(tenantId, ['gestor', 'operador'])"),
    'isTenantTemplateCreator must allow active gestor and operador'
  );

  const templatesBlock = rulesText.match(/match \/templates\/\{templateId\}[\s\S]*?match \/plannings\/\{projectId\}/)?.[0] ?? '';
  const createRule = templatesBlock.match(/allow create:[\s\S]*?allow update:/)?.[0] ?? '';
  const updateRule = templatesBlock.match(/allow update:[\s\S]*?allow delete:/)?.[0] ?? '';

  assert.ok(
    createRule.includes('isTenantTemplateCreator(tenantId)'),
    'templates create must allow active gestor and operador via isTenantTemplateCreator'
  );
  assert.ok(
    updateRule.includes('isTenantTemplateCreator(tenantId)'),
    'templates update must allow active gestor and operador via isTenantTemplateCreator'
  );
  assert.ok(
    updateRule.includes('incoming().createdBy == existing().createdBy'),
    'templates update must keep createdBy immutable'
  );
  assert.ok(
    templatesBlock.includes('allow delete: if isValidId(tenantId) && isValidId(templateId) && isTenantGestor(tenantId);'),
    'templates delete must remain strictly restricted to gestor/admin'
  );
});

test('WorkItem recurrence schema is strictly validated and non-gestor recurrence spawning is forbidden on cronograma lists', () => {
  assert.ok(blueprint.entities.WorkItem.properties.recurrence, 'WorkItem blueprint must define optional recurrence');

  const validWorkItemFn = rulesText.match(/function isValidWorkItem[\s\S]*?function isValidListTemplate/)?.[0] ?? '';
  assert.ok(validWorkItemFn.includes("'recurrence'"), 'isValidWorkItem must allowlist recurrence');
  assert.ok(validWorkItemFn.includes('isOptRecurrence(data)'), 'isValidWorkItem must validate recurrence via isOptRecurrence');

  const recurCreateFn = rulesText.match(/function canCreateRecurringWorkItem[\s\S]*?\/\/ =+/)?.[0] ?? '';
  assert.ok(
    recurCreateFn.includes("get(listPath).data.get('listType', 'cronograma') != 'cronograma'"),
    'canCreateRecurringWorkItem must strictly exclude cronograma lists'
  );
  assert.ok(
    recurCreateFn.includes("newData.itemType == 'tarefa'"),
    'canCreateRecurringWorkItem must restrict recurring creation to tarefa items'
  );
});

test('lists delete allows gestor, superadmin, and project-linked operadores with atomic item cascade via existsAfter', () => {
  const helperFn = rulesText.match(/function matchesProjectOperatorLink[\s\S]*?function isActiveProfileRoleMatch/)?.[0] ?? '';
  assert.ok(helperFn.includes('associatedUids'), 'matchesProjectOperatorLink must check associatedUids');
  assert.ok(helperFn.includes('responsibleUids'), 'matchesProjectOperatorLink must check responsibleUids');
  assert.ok(helperFn.includes('m.profileId in p.memberIds'), 'matchesProjectOperatorLink must match profileId in project.memberIds');
  assert.ok(helperFn.includes("m.role == 'operador'"), 'isProjectLinkedOperatorData must restrict to active operador role');
  assert.ok(helperFn.includes('let memberPath ='), 'hasGestorOrProjectOperatorMember must cache memberPath via let');

  const listsBlock = rulesText.match(/match \/lists\/\{listId\}[\s\S]*?match \/items\/\{itemId\}/)?.[0] ?? '';
  assert.ok(
    listsBlock.includes('allow delete: if isValidId(tenantId) && isValidId(listId) && isGestorOrProjectOperator(tenantId, existing().projectId);'),
    'lists delete must allow gestor, superadmin, and project-linked operadores via isGestorOrProjectOperator'
  );

  const itemsBlock = rulesText.match(/match \/items\/\{itemId\}[\s\S]*?match \/templates\/\{templateId\}/)?.[0] ?? '';
  const itemsDeleteRule = itemsBlock.match(/allow delete:[\s\S]*?;/)?.[0] ?? '';
  assert.ok(
    itemsDeleteRule.includes('isGestorOrResponsibleOperator(tenantId, existing().projectId)'),
    'items delete must preserve direct deletion for gestor and responsible operator'
  );
  assert.ok(
    itemsDeleteRule.includes('isGestorOrProjectOperator(tenantId, existing().projectId)'),
    'items delete must allow project-linked operator during atomic list cascade delete'
  );
  assert.ok(
    itemsDeleteRule.includes('!existsAfter(/databases/$(database)/documents/tenants/$(tenantId)/lists/$(existing().listId))'),
    'items delete by non-responsible linked operator must strictly require parent list deletion via !existsAfter'
  );
});

test('WorkItem effortSize/estimatedHours and Tenant effortConfig are validated and editable by gestor and operational members', () => {
  const validWorkItemFn = rulesText.match(/function isValidWorkItem[\s\S]*?function isValidListTemplate/)?.[0] ?? '';
  assert.ok(validWorkItemFn.includes("'effortSize'"), 'isValidWorkItem must allowlist effortSize');
  assert.ok(validWorkItemFn.includes("'estimatedHours'"), 'isValidWorkItem must allowlist estimatedHours');
  assert.ok(validWorkItemFn.includes('isOptEffortSize(data)'), 'isValidWorkItem must validate effortSize via isOptEffortSize');
  assert.ok(validWorkItemFn.includes('isOptEstimatedHours(data)'), 'isValidWorkItem must validate estimatedHours via isOptEstimatedHours');

  const schedLock = rulesText.match(/function isWorkItemScheduleUnchanged[\s\S]*?function isValidWorkItemUpdateForMember/)?.[0] ?? '';
  assert.equal(schedLock.includes('effortSize'), false, 'Tier 2b schedule lock must allow effortSize edits');
  assert.equal(schedLock.includes('estimatedHours'), false, 'Tier 2b schedule lock must allow estimatedHours edits');

  const validTenantFn = rulesText.match(/function isValidTenant[\s\S]*?function isValidTenantMember/)?.[0] ?? '';
  assert.ok(validTenantFn.includes("'effortConfig'"), 'isValidTenant must allowlist effortConfig');
  assert.ok(validTenantFn.includes('isOptEffortConfig(data)'), 'isValidTenant must validate effortConfig via isOptEffortConfig');

  const tenantsBlock = rulesText.match(/match \/tenants\/\{tenantId\}[\s\S]*?match \/members\/\{memberUid\}/)?.[0] ?? '';
  assert.ok(
    tenantsBlock.includes("isTenantGestor(tenantId)") &&
      tenantsBlock.includes("affectedKeys().hasOnly(['effortConfig', 'updatedAt'])"),
    'tenants update must allow active gestor to update effortConfig'
  );
});

test('TaskList archived/archivedAt/archivedBy fields are validated and writable only by gestor or responsible operator', () => {
  const validListFn = rulesText.match(/function isValidTaskList[\s\S]*?function isValidWorkItem/)?.[0] ?? '';
  assert.ok(validListFn.includes("'archived'"), 'isValidTaskList must allowlist archived');
  assert.ok(validListFn.includes("'archivedAt'"), 'isValidTaskList must allowlist archivedAt');
  assert.ok(validListFn.includes("'archivedBy'"), 'isValidTaskList must allowlist archivedBy');
  assert.ok(validListFn.includes("isOptBool(data, 'archived')"), 'isValidTaskList must validate archived as optional bool');
  assert.ok(validListFn.includes("isOptStr(data, 'archivedAt', 40)"), 'isValidTaskList must validate archivedAt');
  assert.ok(validListFn.includes("isOptStr(data, 'archivedBy', 120)"), 'isValidTaskList must validate archivedBy');

  const listsBlock = rulesText.match(/match \/lists\/\{listId\}[\s\S]*?match \/items\/\{itemId\}/)?.[0] ?? '';
  const listsUpdateRule = listsBlock.match(/allow update:[\s\S]*?;/)?.[0] ?? '';
  assert.ok(listsUpdateRule.includes("'archived'"), 'lists allow update must include archived');
  assert.ok(listsUpdateRule.includes("'archivedAt'"), 'lists allow update must include archivedAt');
  assert.ok(listsUpdateRule.includes("'archivedBy'"), 'lists allow update must include archivedBy');
  assert.ok(
    listsUpdateRule.includes('isGestorOrResponsibleOperator(tenantId, existing().projectId)'),
    'lists archive/unarchive update must remain restricted to project administrative roles'
  );
});
