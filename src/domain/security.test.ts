import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAddManualHistory,
  canBeAssignedToTask,
  canEditOperationalFields,
  canEditPlanning,
  canInviteUsers,
  canManageDependencies,
  canManageTenants,
  canReassignTask,
  canToggleCompletion,
  canUploadAttachment,
  getAssignableUsers,
  isItemVisibleToUser,
  isProjectVisibleToUser,
} from './permissions';
import {
  canMutateTenantProject,
  isSafePersistedAttachmentUrl,
  isSafeResourceUrl,
  MAX_ATTACHMENT_BYTES,
  MAX_PERSISTED_ATTACHMENT_BYTES,
  validateAttachmentFile,
} from './security';
import { INITIAL_ITEMS, INITIAL_PROJECTS, INITIAL_USERS } from '../data/seed';
import type { User } from '../types/pm';

const projectsById = Object.fromEntries(INITIAL_PROJECTS.map((p) => [p.id, p]));

test('fail-closed tenant isolation blocks null/empty tenantId and cross-tenant reads', () => {
  const projBeta = projectsById['proj-beta-frota'];
  const itemBeta = INITIAL_ITEMS.find((i) => i.projectId === 'proj-beta-frota')!;
  const alphaGestor = INITIAL_USERS.find((u) => u.id === 'u-gestor')!;
  const superAdmin = INITIAL_USERS.find((u) => u.id === 'u-superadmin')!;

  const orphanGestor: User = {
    ...alphaGestor,
    id: 'u-orphan',
    tenantId: null,
  };
  const emptyTenantGestor: User = {
    ...alphaGestor,
    id: 'u-empty',
    tenantId: '',
  };

  assert.equal(isProjectVisibleToUser(projBeta, alphaGestor), false);
  assert.equal(isItemVisibleToUser(itemBeta, alphaGestor, projectsById), false);

  assert.equal(isProjectVisibleToUser(projBeta, orphanGestor), false);
  assert.equal(isItemVisibleToUser(itemBeta, orphanGestor, projectsById), false);

  assert.equal(isProjectVisibleToUser(projBeta, emptyTenantGestor), false);
  assert.equal(isItemVisibleToUser(itemBeta, emptyTenantGestor, projectsById), false);

  assert.equal(isProjectVisibleToUser(projBeta, superAdmin), false);
  assert.equal(isItemVisibleToUser(itemBeta, superAdmin, projectsById), false);
});

test('canMutateTenantProject enforces active tenant and tenantId ownership', () => {
  const alphaGestor = INITIAL_USERS.find((u) => u.id === 'u-gestor')!;
  const projAlpha = projectsById['proj-neoconsig'];
  const projBeta = projectsById['proj-beta-frota'];

  assert.equal(canMutateTenantProject(alphaGestor, projAlpha, false), true);
  assert.equal(canMutateTenantProject(alphaGestor, projAlpha, true), false);
  assert.equal(canMutateTenantProject(alphaGestor, projBeta, false), false);
  assert.equal(canMutateTenantProject(alphaGestor, undefined, false), false);
});

test('RBAC boundaries enforce role permissions cleanly', () => {
  const itemAssignedToLucas = INITIAL_ITEMS.find((i) => i.assigneeId === 'u-assistente')!;
  const itemAssignedToCamila = INITIAL_ITEMS.find((i) => i.assigneeId === 'u-operador')!;

  assert.equal(canManageTenants('gestor'), false);
  assert.equal(canManageTenants('superadmin'), true);
  assert.equal(canInviteUsers('operador'), false);
  assert.equal(canEditPlanning('operador'), true);
  assert.equal(canManageDependencies('operador', 'em_planejamento'), true);
  assert.equal(canManageDependencies('operador', 'em_vigor', true), false);
  assert.equal(canManageDependencies('operador', 'em_vigor', false), true);
  assert.equal(canEditPlanning('visualizador'), false);
  assert.equal(canEditPlanning('assistente'), false);

  // Visualizador never mutates
  assert.equal(canToggleCompletion('visualizador', itemAssignedToCamila, 'u-visualizador'), false);
  assert.equal(canEditOperationalFields('visualizador', itemAssignedToCamila, 'u-visualizador'), false);
  assert.equal(canUploadAttachment('visualizador', itemAssignedToCamila, 'u-visualizador'), false);
  assert.equal(canAddManualHistory('visualizador', itemAssignedToCamila, 'u-visualizador'), false);

  // Assistente only mutates own assigned items
  assert.equal(canEditOperationalFields('assistente', itemAssignedToLucas, 'u-assistente'), true);
  assert.equal(canEditOperationalFields('assistente', itemAssignedToCamila, 'u-assistente'), false);
  assert.equal(canUploadAttachment('assistente', itemAssignedToCamila, 'u-assistente'), false);
});

test('validateAttachmentFile rejects disallowed extensions and oversized files', () => {
  assert.equal(validateAttachmentFile({ name: 'evidencia.pdf', size: 2048 }).valid, true);
  assert.equal(validateAttachmentFile({ name: 'relatorio.docx', size: 1024 }).valid, true);

  const htmlUpload = validateAttachmentFile({ name: 'payload.html', size: 512 });
  assert.equal(htmlUpload.valid, false);

  const svgUpload = validateAttachmentFile({ name: 'diagram.svg', size: 512 });
  assert.equal(svgUpload.valid, false);

  const exeUpload = validateAttachmentFile({ name: 'setup.exe', size: 512 });
  assert.equal(exeUpload.valid, false);

  const hugeUpload = validateAttachmentFile({
    name: 'backup.pdf',
    size: MAX_ATTACHMENT_BYTES + 1,
  });
  assert.equal(hugeUpload.valid, false);
  const oversizedPersisted = validateAttachmentFile(
    { name: 'grande.pdf', size: MAX_PERSISTED_ATTACHMENT_BYTES + 1 },
    { maxBytes: MAX_PERSISTED_ATTACHMENT_BYTES, maxLabel: '450 KB' }
  );
  assert.equal(oversizedPersisted.valid, false);
});

test('isSafeResourceUrl and isSafePersistedAttachmentUrl permit safe data/https URLs and block HTML/JS', () => {
  assert.equal(isSafeResourceUrl('blob:http://localhost:3000/1234-5678'), true);
  assert.equal(isSafeResourceUrl('https://files.example.com/doc.pdf'), true);
  assert.equal(isSafeResourceUrl('data:application/pdf;base64,JVBERi0xLjQK'), true);
  assert.equal(isSafePersistedAttachmentUrl('data:application/pdf;base64,JVBERi0xLjQK'), true);
  assert.equal(isSafePersistedAttachmentUrl('blob:http://localhost:3000/1234-5678'), false);
  assert.equal(isSafeResourceUrl('javascript:alert(1)'), false);
  assert.equal(isSafeResourceUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeResourceUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeResourceUrl(''), false);
});

test('Gestor and Operador can assign tasks to any operador, gestor, or assistente (excluding visualizador and superadmin)', () => {
  assert.equal(canReassignTask('gestor'), true);
  assert.equal(canReassignTask('operador'), true);
  assert.equal(canReassignTask('assistente'), false);
  assert.equal(canReassignTask('visualizador'), false);
  assert.equal(canReassignTask('superadmin'), false);

  assert.equal(canBeAssignedToTask('operador'), true);
  assert.equal(canBeAssignedToTask('gestor'), true);
  assert.equal(canBeAssignedToTask('assistente'), true);
  assert.equal(canBeAssignedToTask('visualizador'), false);
  assert.equal(canBeAssignedToTask('superadmin'), false);

  const alphaUsers = INITIAL_USERS.filter((u) => u.tenantId === 'tenant-alpha');
  const assignable = getAssignableUsers(alphaUsers);
  assert.deepEqual(
    assignable.map((u) => u.role).sort(),
    ['assistente', 'gestor', 'operador']
  );
});

test('gestor sees everything, operador sees only associated projects with all tasks in them, and assistente sees only own tasks', () => {
  const gestor = INITIAL_USERS.find((u) => u.id === 'u-gestor')!;
  const operador = INITIAL_USERS.find((u) => u.id === 'u-operador')!;
  const assistente = INITIAL_USERS.find((u) => u.id === 'u-assistente')!;
  const visualizador = INITIAL_USERS.find((u) => u.id === 'u-visualizador')!;
  const projNeoconsig = projectsById['proj-neoconsig'];
  const projUnassociated = {
    ...projectsById['proj-portal'],
    id: 'proj-unassociated',
    memberIds: [gestor.id],
  };
  const extendedProjects = { ...projectsById, [projUnassociated.id]: projUnassociated };
  const assistenteTask = INITIAL_ITEMS.find((i) => i.assigneeId === 'u-assistente')!;
  const unassociatedTask = {
    ...INITIAL_ITEMS.find((i) => i.projectId === 'proj-portal')!,
    id: 't-unassociated',
    projectId: projUnassociated.id,
  };

  // Gestor sees all projects and tasks
  assert.equal(isProjectVisibleToUser(projUnassociated, gestor), true);
  assert.equal(isItemVisibleToUser(unassociatedTask, gestor, extendedProjects), true);
  assert.equal(isItemVisibleToUser(assistenteTask, gestor, extendedProjects), true);

  // Operador sees only associated projects (Neoconsig yes, Unassociated no) and all tasks inside them
  assert.equal(isProjectVisibleToUser(projNeoconsig, operador), true);
  assert.equal(isProjectVisibleToUser(projUnassociated, operador), false);
  assert.equal(isItemVisibleToUser(unassociatedTask, operador, extendedProjects), false);
  assert.equal(isItemVisibleToUser(assistenteTask, operador, extendedProjects), true);

  // Visualizador and Assistente boundaries
  assert.equal(isProjectVisibleToUser(projUnassociated, visualizador), false);
  assert.equal(isItemVisibleToUser(unassociatedTask, assistente, extendedProjects), false);
  assert.equal(isItemVisibleToUser(assistenteTask, assistente, extendedProjects), true);
});
