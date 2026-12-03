import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInviteAccessUrl,
  isPrivateDevOrigin,
  parseInviteContextFromUrl,
  resolvePublicInviteOrigin,
  sanitizeFirebaseEmailLinkUrl,
  stripInviteQueryParamsFromUrl,
} from './inviteLink';

test('buildInviteAccessUrl converts ais-dev preview host to public ais-pre host and never emits reserved tenantId', () => {
  const url = buildInviteAccessUrl({
    origin: 'https://ais-dev-example.us-east1.run.app/',
    email: 'Guilherme.Acosta@ComplySolution.com.br',
    tenantId: 'tenant-comply-1',
    tenantName: 'Comply Solution',
  });

  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://ais-pre-example.us-east1.run.app');
  assert.equal(parsed.searchParams.has('tenantId'), false);
  assert.equal(parsed.searchParams.get('inviteTenant'), 'tenant-comply-1');
  assert.equal(
    parsed.searchParams.get('inviteEmail'),
    'guilherme.acosta@complysolution.com.br'
  );
  assert.equal(parsed.searchParams.get('inviteTenantName'), 'Comply Solution');
});

test('resolvePublicInviteOrigin and isPrivateDevOrigin distinguish private dev/local from shared public URLs', () => {
  assert.equal(isPrivateDevOrigin('https://ais-dev-abc.us-east1.run.app'), true);
  assert.equal(isPrivateDevOrigin('http://localhost:3000'), true);
  assert.equal(isPrivateDevOrigin('https://ais-pre-abc.us-east1.run.app'), false);
  assert.equal(
    resolvePublicInviteOrigin('https://ais-dev-abc.us-east1.run.app'),
    'https://ais-pre-abc.us-east1.run.app'
  );
  assert.equal(
    resolvePublicInviteOrigin('http://localhost:3000', 'https://app.empresa.com.br/'),
    'https://app.empresa.com.br'
  );
});

test('sanitizeFirebaseEmailLinkUrl strips reserved tenantId from legacy and nested continueUrl links', () => {
  const legacyUrl =
    'https://ais-dev-example.run.app/?tenantId=tenant-abc&apiKey=k&oobCode=code123&mode=signIn';
  const cleaned = sanitizeFirebaseEmailLinkUrl(legacyUrl);
  const parsed = new URL(cleaned);
  assert.equal(parsed.searchParams.has('tenantId'), false);
  assert.equal(parsed.searchParams.get('inviteTenant'), 'tenant-abc');
  assert.equal(parsed.searchParams.get('oobCode'), 'code123');
  assert.equal(parsed.searchParams.get('mode'), 'signIn');

  const nestedUrl =
    'https://project.firebaseapp.com/__/auth/action?apiKey=k&mode=signIn&oobCode=code999&continueUrl=' +
    encodeURIComponent('https://ais-dev-example.run.app/?tenantId=tenant-xyz');
  const cleanedNested = sanitizeFirebaseEmailLinkUrl(nestedUrl);
  const parsedNested = new URL(cleanedNested);
  const inner = new URL(parsedNested.searchParams.get('continueUrl')!);
  assert.equal(inner.searchParams.has('tenantId'), false);
  assert.equal(inner.searchParams.get('inviteTenant'), 'tenant-xyz');
});

test('parseInviteContextFromUrl and stripInviteQueryParamsFromUrl handle invite and email-link params', () => {
  const ctx = parseInviteContextFromUrl(
    'https://ais-dev-example.run.app/?inviteTenant=t-1&inviteEmail=user%40corp.com.br&inviteTenantName=Minha+Empresa&mode=signIn&oobCode=abc'
  );
  assert.deepEqual(ctx, {
    tenantId: 't-1',
    email: 'user@corp.com.br',
    tenantName: 'Minha Empresa',
    isEmailSignInLink: true,
  });

  const stripped = stripInviteQueryParamsFromUrl(
    'https://ais-dev-example.run.app/app?inviteTenant=t-1&inviteEmail=a@b.com&mode=signIn&oobCode=1&keep=yes'
  );
  assert.equal(stripped, '/app?keep=yes');
});
