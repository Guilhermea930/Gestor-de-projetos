import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkItemPathVariables,
  evaluateCreateWorkItemRulePreconditions,
  evaluateMemberUidsConsistency,
  evaluateUpdateWorkItemRulePreconditions,
  formatRuleEvaluationDiagnosticHint,
  isMemberResponsibleForProjectDoc,
  WORK_ITEM_REQUIRED_FIELDS,
} from './itemWriteDiagnostics';

test('buildWorkItemPathVariables captures raw vs sanitized IDs and all rule paths', () => {
  const vars = buildWorkItemPathVariables({
    rawTenantId: 'tenant-mwzaepq3-jzic',
    cleanTenantId: 'tenant-mwzaepq3-jzic',
    rawItemId: 'quick-list-1-2',
    cleanItemId: 'quick-list-1-2',
    projectId: 'proj-1',
    listId: 'list-1',
    authUid: 'uid-gestor',
  });
  assert.equal(vars.documentPath, 'tenants/tenant-mwzaepq3-jzic/items/quick-list-1-2');
  assert.equal(vars.projectPath, 'tenants/tenant-mwzaepq3-jzic/projects/proj-1');
  assert.equal(vars.listPath, 'tenants/tenant-mwzaepq3-jzic/lists/list-1');
  assert.equal(vars.memberPath, 'tenants/tenant-mwzaepq3-jzic/members/uid-gestor');
  assert.equal(vars.tenantIdChangedBySanitizer, false);
  assert.equal(vars.itemIdChangedBySanitizer, false);
});

test('evaluateCreateWorkItemRulePreconditions detects existing document collision on setDoc', () => {
  const report = evaluateCreateWorkItemRulePreconditions({
    authUid: 'uid-gestor',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'gestor' } },
    projectDoc: { readable: true, exists: true },
    listDoc: { readable: true, exists: true },
    existingItemDoc: { readable: true, exists: true, data: { id: 'quick-1' } },
    payload: {
      id: 'quick-1',
      tenantId: 'tenant-1',
      projectId: 'proj-1',
      listId: 'list-1',
      ownerUid: 'uid-owner',
      memberUids: ['uid-owner', 'uid-gestor'],
    },
    cleanTenantId: 'tenant-1',
    cleanItemId: 'quick-1',
  });
  assert.equal(report.ruleVerdict, 'likely_denied');
  assert.ok(report.failedChecks.some((c) => c.includes('document_already_exists')));
});

test('evaluateCreateWorkItemRulePreconditions detects missing project/list or non-operator role', () => {
  const report = evaluateCreateWorkItemRulePreconditions({
    authUid: 'uid-assistente',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'assistente' } },
    projectDoc: { readable: true, exists: false },
    listDoc: { readable: true, exists: true },
    existingItemDoc: { readable: true, exists: false },
    payload: {
      id: 'item-1',
      tenantId: 'tenant-1',
      projectId: 'proj-missing',
      listId: 'list-1',
      ownerUid: 'uid-owner',
      memberUids: ['uid-owner', 'uid-assistente'],
    },
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-1',
  });
  assert.equal(report.ruleVerdict, 'likely_denied');
  assert.ok(report.failedChecks.some((c) => c.includes('isTenantOperatorOrGestor()')));
  assert.ok(report.failedChecks.some((c) => c.includes('exists(project)')));
});

function makeValidExistingItem(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'item-1',
    tenantId: 'tenant-1',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'tarefa',
    name: 'Tarefa teste',
    startDate: null,
    dueDate: null,
    assigneeId: null,
    description: '',
    checklist: [],
    priority: 'normal',
    status: 'pendente',
    completed: false,
    attachments: [],
    history: [],
    order: 1,
    ownerUid: 'uid-owner',
    memberUids: ['uid-owner', 'uid-assist'],
    createdAt: { seconds: 1700000000 },
    updatedAt: { seconds: 1700000000 },
    ...overrides,
  };
}

test('evaluateUpdateWorkItemRulePreconditions detects disallowed keys for assistente and missing existing fields', () => {
  const baseData = makeValidExistingItem({ id: 'item-2' });
  delete baseData.description;

  const report = evaluateUpdateWorkItemRulePreconditions({
    authUid: 'uid-assist',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'assistente' } },
    existingItemDoc: { readable: true, exists: true, data: baseData },
    patchKeys: ['name', 'completed', 'updatedAt'],
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-2',
  });
  assert.equal(report.ruleVerdict, 'likely_denied');
  assert.deepEqual(report.disallowedKeys, ['name']);
  assert.deepEqual(report.missingExistingKeys, ['description']);
  assert.ok(report.failedChecks.some((c) => c.includes('rejects keys: [name]')));
  assert.ok(report.failedChecks.some((c) => c.includes('description')));
});

test('evaluateUpdateWorkItemRulePreconditions allows assistente completion even on legacy item missing blockedByIds', () => {
  const baseData = makeValidExistingItem({ id: 'item-legacy' });

  const report = evaluateUpdateWorkItemRulePreconditions({
    authUid: 'uid-assist',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'assistente' } },
    existingItemDoc: { readable: true, exists: true, data: baseData },
    patchKeys: ['status', 'completed', 'timeLogs', 'history', 'updatedAt'],
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-legacy',
  });
  assert.equal(report.ruleVerdict, 'likely_allowed');
  assert.deepEqual(report.failedChecks, []);
});

test('evaluateMemberUidsConsistency flags missing current user in Firestore or local memberUids', () => {
  const missingRemote = evaluateMemberUidsConsistency({
    currentUid: 'uid-nicole',
    isSuperAdmin: false,
    localOwnerUid: 'uid-owner',
    localMemberUids: ['uid-owner', 'uid-nicole'],
    remoteOwnerUid: 'uid-owner',
    remoteMemberUids: ['uid-owner'],
    memberDocActive: true,
  });
  assert.equal(missingRemote.isConsistent, false);
  assert.equal(missingRemote.userMissingInRemoteTenant, true);
  assert.ok(missingRemote.warningMessage?.includes('Firestore'));

  const missingLocal = evaluateMemberUidsConsistency({
    currentUid: 'uid-nicole',
    isSuperAdmin: false,
    localOwnerUid: 'uid-owner',
    localMemberUids: ['uid-owner'],
    remoteOwnerUid: 'uid-owner',
    remoteMemberUids: ['uid-owner', 'uid-nicole'],
    memberDocActive: true,
  });
  assert.equal(missingLocal.isConsistent, false);
  assert.equal(missingLocal.userMissingInLocalTenant, true);
  assert.deepEqual(missingLocal.divergentUids, ['uid-nicole']);

  const ok = evaluateMemberUidsConsistency({
    currentUid: 'uid-nicole',
    isSuperAdmin: false,
    localOwnerUid: 'uid-owner',
    localMemberUids: ['uid-owner', 'uid-nicole'],
    remoteOwnerUid: 'uid-owner',
    remoteMemberUids: ['uid-owner', 'uid-nicole'],
    memberDocActive: true,
  });
  assert.equal(ok.isConsistent, true);
  assert.equal(ok.warningMessage, null);
});

test('evaluateCreateWorkItemRulePreconditions distinguishes responsible vs linked-only operador via project responsibleUids', () => {
  const basePayload = {
    id: 'item-op-1',
    tenantId: 'tenant-1',
    projectId: 'proj-1',
    listId: 'list-1',
    ownerUid: 'uid-owner',
    memberUids: ['uid-owner', 'uid-op-linked', 'uid-op-resp'],
  };

  const deniedLinked = evaluateCreateWorkItemRulePreconditions({
    authUid: 'uid-op-linked',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'operador' } },
    projectDoc: {
      readable: true,
      exists: true,
      data: { associatedUids: ['uid-op-linked', 'uid-op-resp'], responsibleUids: ['uid-op-resp'] },
    },
    listDoc: { readable: true, exists: true },
    existingItemDoc: { readable: true, exists: false },
    payload: basePayload,
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-op-1',
  });
  assert.equal(deniedLinked.ruleVerdict, 'likely_denied');
  assert.ok(deniedLinked.failedChecks.some((c) => c.includes('responsibleUids')));

  const allowedResp = evaluateCreateWorkItemRulePreconditions({
    authUid: 'uid-op-resp',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'operador' } },
    projectDoc: {
      readable: true,
      exists: true,
      data: { associatedUids: ['uid-op-linked', 'uid-op-resp'], responsibleUids: ['uid-op-resp'] },
    },
    listDoc: { readable: true, exists: true },
    existingItemDoc: { readable: true, exists: false },
    payload: basePayload,
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-op-1',
  });
  assert.equal(allowedResp.ruleVerdict, 'likely_allowed');
  assert.deepEqual(allowedResp.failedChecks, []);
});

test('evaluateUpdateWorkItemRulePreconditions enforces Tier 2b for linked-only operador and allows Tier 1b for responsible operador', () => {
  const baseData = makeValidExistingItem({ id: 'item-op-upd' });
  const projectData = {
    associatedUids: ['uid-op-linked', 'uid-op-resp'],
    responsibleUids: ['uid-op-resp'],
  };

  const linkedOperational = evaluateUpdateWorkItemRulePreconditions({
    authUid: 'uid-op-linked',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'operador' } },
    projectDoc: { readable: true, exists: true, data: projectData },
    existingItemDoc: { readable: true, exists: true, data: baseData },
    patchKeys: ['status', 'completed', 'timeLogs', 'updatedAt'],
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-op-upd',
  });
  assert.equal(linkedOperational.ruleVerdict, 'likely_allowed');

  const linkedStructural = evaluateUpdateWorkItemRulePreconditions({
    authUid: 'uid-op-linked',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'operador' } },
    projectDoc: { readable: true, exists: true, data: projectData },
    existingItemDoc: { readable: true, exists: true, data: baseData },
    patchKeys: ['assigneeId', 'dueDate', 'updatedAt'],
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-op-upd',
  });
  assert.equal(linkedStructural.ruleVerdict, 'likely_denied');
  assert.ok(linkedStructural.failedChecks.some((c) => c.includes('responsibleUids')));

  const responsibleStructural = evaluateUpdateWorkItemRulePreconditions({
    authUid: 'uid-op-resp',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'operador' } },
    projectDoc: { readable: true, exists: true, data: projectData },
    existingItemDoc: { readable: true, exists: true, data: baseData },
    patchKeys: ['assigneeId', 'dueDate', 'updatedAt'],
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-op-upd',
  });
  assert.equal(responsibleStructural.ruleVerdict, 'likely_allowed');
});

test('isMemberResponsibleForProjectDoc and evaluators accept verified member profileId even when responsibleUids is empty', () => {
  const projectWithEmptyUids = {
    memberIds: ['prof-op-1', 'prof-op-2'],
    responsibleOperatorIds: ['prof-op-1'],
    responsibleUids: [],
  };

  assert.equal(
    isMemberResponsibleForProjectDoc({
      authUid: 'uid-op-1',
      memberData: { status: 'ativo', role: 'operador', profileId: 'prof-op-1' },
      projectData: projectWithEmptyUids,
    }),
    true
  );

  assert.equal(
    isMemberResponsibleForProjectDoc({
      authUid: 'uid-op-2',
      memberData: { status: 'ativo', role: 'operador', profileId: 'prof-op-2' },
      projectData: projectWithEmptyUids,
    }),
    false
  );

  const allowedCreate = evaluateCreateWorkItemRulePreconditions({
    authUid: 'uid-op-1',
    emailVerified: true,
    isAdmin: false,
    memberDoc: {
      readable: true,
      exists: true,
      data: { status: 'ativo', role: 'operador', profileId: 'prof-op-1' },
    },
    projectDoc: { readable: true, exists: true, data: projectWithEmptyUids },
    listDoc: { readable: true, exists: true },
    existingItemDoc: { readable: true, exists: false },
    payload: {
      id: 'item-prof-1',
      tenantId: 'tenant-1',
      projectId: 'proj-1',
      listId: 'list-1',
      ownerUid: 'uid-owner',
      memberUids: ['uid-owner', 'uid-op-1'],
    },
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-prof-1',
  });
  assert.equal(allowedCreate.ruleVerdict, 'likely_allowed');

  const deniedCreate = evaluateCreateWorkItemRulePreconditions({
    authUid: 'uid-op-2',
    emailVerified: true,
    isAdmin: false,
    memberDoc: {
      readable: true,
      exists: true,
      data: { status: 'ativo', role: 'operador', profileId: 'prof-op-2' },
    },
    projectDoc: { readable: true, exists: true, data: projectWithEmptyUids },
    listDoc: { readable: true, exists: true },
    existingItemDoc: { readable: true, exists: false },
    payload: {
      id: 'item-prof-2',
      tenantId: 'tenant-1',
      projectId: 'proj-1',
      listId: 'list-1',
      ownerUid: 'uid-owner',
      memberUids: ['uid-owner', 'uid-op-2'],
    },
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-prof-2',
  });
  assert.equal(deniedCreate.ruleVerdict, 'likely_denied');
  assert.ok(
    formatRuleEvaluationDiagnosticHint(deniedCreate)?.includes('Operador responsável'),
    'Expected Portuguese diagnostic hint for non-responsible operator'
  );
});

test('evaluateUpdateWorkItemRulePreconditions enforces full 29-field parity while allowing legacy weight 0 and null optional fields', () => {
  const validLegacyDoc = {
    id: 'item-legacy-1',
    tenantId: 'tenant-1',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'tarefa',
    name: 'Atividade legada',
    weight: 0,
    startDate: null,
    dueDate: '2026-12-31',
    completedDate: null,
    assigneeId: null,
    description: '',
    checklist: [],
    breakdownEnabled: null,
    breakdownItems: null,
    priority: 'normal',
    status: 'pendente',
    completed: false,
    attachments: [],
    timeLogs: null,
    history: [],
    order: 0,
    blockedByIds: null,
    dependencies: null,
    ownerUid: 'uid-owner',
    memberUids: ['uid-owner', 'uid-gestor'],
    createdAt: { seconds: 1700000000, nanoseconds: 0 },
    updatedAt: { seconds: 1700000000, nanoseconds: 0 },
  };

  const legacyAllowed = evaluateUpdateWorkItemRulePreconditions({
    authUid: 'uid-gestor',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'gestor' } },
    existingItemDoc: { readable: true, exists: true, data: validLegacyDoc },
    patchKeys: ['assigneeId', 'updatedAt'],
    patchPayload: { assigneeId: 'u-1' },
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-legacy-1',
  });
  assert.equal(legacyAllowed.ruleVerdict, 'likely_allowed');
  assert.deepEqual(legacyAllowed.failedChecks, []);

  const invalidFields = evaluateUpdateWorkItemRulePreconditions({
    authUid: 'uid-gestor',
    emailVerified: true,
    isAdmin: false,
    memberDoc: { readable: true, exists: true, data: { status: 'ativo', role: 'gestor' } },
    existingItemDoc: {
      readable: true,
      exists: true,
      data: {
        ...validLegacyDoc,
        unexpectedLegacyKey: true,
        weight: -5,
        dueDate: '2026-12-31T23:59:59.999Z',
        checklist: ['not-a-map'],
        dependencies: ['not-a-map'],
      },
    },
    patchKeys: ['assigneeId', 'updatedAt'],
    patchPayload: { assigneeId: 'u-1' },
    cleanTenantId: 'tenant-1',
    cleanItemId: 'item-legacy-1',
  });
  assert.equal(invalidFields.ruleVerdict, 'likely_denied');
  assert.ok(invalidFields.failedChecks.some((c) => c.includes('unexpected fields')));
  assert.ok(invalidFields.failedChecks.some((c) => c.includes('invalid weight')));
  assert.ok(invalidFields.failedChecks.some((c) => c.includes('invalid dueDate')));
  assert.ok(invalidFields.failedChecks.some((c) => c.includes('invalid checklist')));
  assert.ok(invalidFields.failedChecks.some((c) => c.includes('invalid dependencies')));
});




