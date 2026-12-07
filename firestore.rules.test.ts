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
  assert.ok(rulesText.includes('keys().hasOnly('));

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
  const membersBlockMatch = rulesText.match(/match \/members\/\{memberUid\}[\s\S]*?match \/profiles\/\{profileId\}/);
  assert.ok(membersBlockMatch, 'Expected members block');
  const membersBlock = membersBlockMatch[0];
  assert.ok(membersBlock.includes("status == 'aceito'"));
  assert.ok(membersBlock.includes('acceptedUid == request.auth.uid'));
  assert.ok(membersBlock.includes('request.auth.token.email.lower()'));
  assert.ok(membersBlock.includes("'inviteId'"));

  const invitesBlockMatch = rulesText.match(/match \/invites\/\{inviteId\}[\s\S]*?match \/teams\/\{teamId\}/);
  assert.ok(invitesBlockMatch, 'Expected invites block');
  assert.ok(invitesBlockMatch[0].includes('existing().acceptedUid != request.auth.uid'));

  const tier2bMatch = rulesText.match(/\/\/ Tier 2b:[\s\S]*?hasTenantRoleIn\(tenantId,\s*\['gestor',\s*'operador',\s*'assistente'\]\)/);
  assert.ok(tier2bMatch, 'Expected Tier 2b block');
  const tier2b = tier2bMatch[0];
  for (const field of ['description', 'checklist', 'priority', 'status', 'completed', 'attachments', 'timeLogs', 'history', 'updatedAt']) {
    assert.ok(tier2b.includes(`'${field}'`), `Tier 2b missing operational field ${field}`);
  }
  for (const forbidden of ['assigneeId', 'name', 'dueDate', 'startDate', 'blockedByIds']) {
    assert.equal(tier2b.includes(`'${forbidden}'`), false, `Tier 2b must not allow ${forbidden}`);
  }

  const itemsMatch = rulesText.match(/match \/items\/\{itemId\}[\s\S]*?match \/templates\/\{templateId\}/);
  assert.ok(itemsMatch, 'Expected items block');
  const itemsBlock = itemsMatch[0];
  const tier2bPos = itemsBlock.indexOf('// Tier 2b:');
  const tier1bPos = itemsBlock.indexOf('// Tier 1b:');
  const tier1Pos = itemsBlock.indexOf('// Tier 1:');
  assert.ok(tier2bPos > 0 && tier1bPos > tier2bPos && tier1Pos > tier1bPos, 'Tier 2b must precede Tier 1b and Tier 1');
  assert.ok(
    itemsBlock.includes('isProjectResponsibleOperator(tenantId, existing().projectId)'),
    'Tier 1b must scope operador full schedule/assignee updates to project-responsible operator'
  );
  assert.ok(
    tier2b.indexOf('affectedKeys().hasOnly(') < tier2b.indexOf('hasTenantRoleIn('),
    'Tier 2b must check affectedKeys() before hasTenantRoleIn() DB lookups'
  );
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
  assert.ok(fnMatch[0].includes("(!('blockedByIds' in data) || isStringList(data.blockedByIds, 30))"));
  assert.ok(fnMatch[0].includes("'encerrado'"));
});

test('lists, plannings, and governances rules support versioned flag and project-responsible operator editing', () => {
  const listsBlock = rulesText.match(/match \/lists\/\{listId\}[\s\S]*?match \/items\/\{itemId\}/)?.[0] ?? '';
  assert.ok(listsBlock.includes("'versioned'"), 'lists update must allow versioned');
  assert.ok(listsBlock.includes('isProjectResponsibleOperator'), 'lists must allow project-responsible operator');

  const planningsBlock = rulesText.match(/match \/plannings\/\{projectId\}[\s\S]*?match \/governances\/\{projectId\}/)?.[0] ?? '';
  assert.ok(planningsBlock.includes("'restricoes'"));
  assert.ok(planningsBlock.includes("'comunicacao'"));
  assert.ok(planningsBlock.includes("'qualidade'"));
  assert.ok(planningsBlock.includes("'reportReminderEnabled'"));
  assert.ok(planningsBlock.includes('isProjectResponsibleOperator'), 'plannings must allow project-responsible operator');

  const govBlock = rulesText.match(/match \/governances\/\{projectId\}[\s\S]*?match \/activities\/\{activityId\}/)?.[0] ?? '';
  assert.ok(govBlock.includes('isProjectResponsibleOperator'), 'governances must allow project-responsible operator');
  assert.equal(rulesText.includes('isProjectAssociatedOperator'), false, 'Legacy isProjectAssociatedOperator helper must be fully replaced');
});

test('digestConfigs and digestLogs enforce non-PII schema, self-scoped operational writes, and append-only logs', () => {
  const configsBlock = rulesText.match(/match \/digestConfigs\/\{configId\}[\s\S]*?match \/digestLogs\/\{logId\}/)?.[0] ?? '';
  assert.ok(configsBlock.includes('isValidDailyDigestConfig'), 'digestConfigs must invoke isValidDailyDigestConfig');
  assert.ok(configsBlock.includes('incoming().recipientUid == request.auth.uid'), 'non-gestor create must bind recipientUid to caller');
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
  const tier2bMatch = rulesText.match(/\/\/ Tier 2b:[\s\S]*?hasTenantRoleIn\(tenantId,\s*\['gestor',\s*'operador',\s*'assistente'\]\)/);
  assert.ok(tier2bMatch, 'Expected Tier 2b block');
  const tier2b = tier2bMatch[0];
  for (const field of ['completedDate', 'breakdownEnabled', 'breakdownItems']) {
    assert.ok(tier2b.includes(`'${field}'`), `Tier 2b must allow operational field ${field}`);
  }

  assert.ok(rulesText.includes("data.listType in ['cronograma', 'tarefas_adicionais', 'acoes_extras']"));
  assert.ok(rulesText.includes("(!('weight' in data) ||"));
  assert.ok(rulesText.includes("(!('dependencies' in data) ||"));
});

test('personalDemands rules enforce ownerUid isolation, gestor read/backfill, and non-viewer creation', () => {
  const pdBlock = rulesText.match(/match \/personalDemands\/\{demandId\}[\s\S]*$/)?.[0] ?? '';
  assert.ok(pdBlock.includes('isValidPersonalDemand'), 'personalDemands must invoke isValidPersonalDemand');
  assert.ok(pdBlock.includes('incoming().ownerUid == request.auth.uid'), 'personalDemands create must bind ownerUid');
  assert.ok(pdBlock.includes('isTenantOperationalWriter(tenantId)'), 'personalDemands must restrict creation to operational roles (excluding visualizador)');
  assert.ok(pdBlock.includes("request.auth.uid in existing().gestorUids"), 'personalDemands list must scope gestor reads via gestorUids without get()');
});


