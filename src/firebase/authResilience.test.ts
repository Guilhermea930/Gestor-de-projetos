import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAuthSyncError,
  extractFirebaseAuthErrorCode,
  handleAuthBackgroundSyncError,
  installAuthStorageEventGuard,
  isFirebaseAuthStorageSyncFailure,
  type AuthLike,
} from './authResilience';

test('extractFirebaseAuthErrorCode reads FirebaseError code and formatted message', () => {
  assert.equal(
    extractFirebaseAuthErrorCode({ code: 'auth/network-request-failed' }),
    'auth/network-request-failed'
  );
  assert.equal(
    extractFirebaseAuthErrorCode({ code: 'user-token-expired' }),
    'auth/user-token-expired'
  );
  assert.equal(
    extractFirebaseAuthErrorCode(new Error('Firebase: Error (auth/invalid-refresh-token).')),
    'auth/invalid-refresh-token'
  );
  assert.equal(extractFirebaseAuthErrorCode(new Error('Random failure')), null);
});

test('classifyAuthSyncError distinguishes transient network failures vs invalidated sessions', () => {
  assert.equal(classifyAuthSyncError({ code: 'auth/network-request-failed' }), 'transient');
  assert.equal(classifyAuthSyncError({ code: 'auth/too-many-requests' }), 'transient');
  assert.equal(classifyAuthSyncError(new TypeError('Failed to fetch')), 'transient');

  assert.equal(classifyAuthSyncError({ code: 'auth/user-token-expired' }), 'session_invalidated');
  assert.equal(classifyAuthSyncError({ code: 'auth/invalid-refresh-token' }), 'session_invalidated');
  assert.equal(classifyAuthSyncError({ code: 'auth/user-disabled' }), 'session_invalidated');

  assert.equal(classifyAuthSyncError(new Error('Something unrelated')), 'other');
});

test('isFirebaseAuthStorageSyncFailure matches Firebase Auth background sync stack only', () => {
  const storageErr = Object.assign(new Error('Firebase: Error (auth/network-request-failed).'), {
    code: 'auth/network-request-failed',
    stack: [
      'FirebaseError: Firebase: Error (auth/network-request-failed).',
      '    at _fail (firebase_auth.js:408:27)',
      '    at _performFetchWithErrorHandling (firebase_auth.js:765:8)',
      '    at async requestStsToken (firebase_auth.js:1256:55)',
      '    at async _onStorageEvent (firebase_auth.js:2162:37)',
    ].join('\n'),
  });
  assert.equal(isFirebaseAuthStorageSyncFailure(storageErr), true);

  const appErr = new Error('Unhandled error inside React component');
  assert.equal(isFirebaseAuthStorageSyncFailure(appErr), false);

  const unrelatedAuthErr = Object.assign(new Error('Firebase: Error (auth/wrong-password).'), {
    code: 'auth/wrong-password',
    stack: 'Error at signInWithEmail (FirebaseContext.tsx:311:19)',
  });
  assert.equal(isFirebaseAuthStorageSyncFailure(unrelatedAuthErr), false);
});

test('installAuthStorageEventGuard swallows and handles transient _onStorageEvent errors without rejecting or signing out', async () => {
  let signOutCalls = 0;
  let transientCalls = 0;
  const authMock: AuthLike = {
    currentUser: { uid: 'u1' },
    async signOut() {
      signOutCalls += 1;
      authMock.currentUser = null;
    },
    async _onStorageEvent() {
      throw Object.assign(new Error('Firebase: Error (auth/network-request-failed).'), {
        code: 'auth/network-request-failed',
      });
    },
  };

  const installed = installAuthStorageEventGuard(authMock, {
    onTransientNetworkError: () => {
      transientCalls += 1;
    },
  });
  assert.equal(installed, true);
  // Idempotent on second call
  assert.equal(installAuthStorageEventGuard(authMock), true);

  // Must resolve cleanly (no unhandled rejection)
  await authMock._onStorageEvent?.();
  assert.equal(signOutCalls, 0);
  assert.equal(transientCalls, 1);
  assert.notEqual(authMock.currentUser, null);
});

test('installAuthStorageEventGuard signs out and notifies when _onStorageEvent reports invalidated session', async () => {
  let signOutCalls = 0;
  const invalidatedMsgs: string[] = [];
  const removed: unknown[] = [];
  const added: unknown[] = [];
  const initialBound = () => {};

  const authMock: AuthLike = {
    currentUser: { uid: 'u1' },
    async signOut() {
      signOutCalls += 1;
      authMock.currentUser = null;
    },
    async _onStorageEvent() {
      throw Object.assign(new Error('Firebase: Error (auth/user-token-expired).'), {
        code: 'auth/user-token-expired',
      });
    },
    persistenceManager: {
      fullUserKey: 'firebase:authUser:key:[DEFAULT]',
      boundEventHandler: initialBound,
      persistence: {
        _removeListener(_key, fn) {
          removed.push(fn);
        },
        _addListener(_key, fn) {
          added.push(fn);
        },
      },
    },
  };

  installAuthStorageEventGuard(authMock, {
    onSessionInvalidated: (msg) => {
      invalidatedMsgs.push(msg);
    },
  });

  assert.equal(removed.length, 1);
  assert.equal(removed[0], initialBound);
  assert.equal(added.length, 1);
  assert.notEqual(added[0], initialBound);

  // Invoke the rebound persistence listener directly
  const reboundFn = added[0] as () => Promise<void>;
  await reboundFn();

  assert.equal(signOutCalls, 1);
  assert.equal(authMock.currentUser, null);
  assert.equal(invalidatedMsgs.length, 1);
  assert.ok(invalidatedMsgs[0].includes('Faça login novamente'));
});

test('handleAuthBackgroundSyncError deduplicates concurrent signOut calls', async () => {
  let signOutCalls = 0;
  const authMock: Pick<AuthLike, 'currentUser' | 'signOut'> = {
    currentUser: { uid: 'u1' },
    async signOut() {
      signOutCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      authMock.currentUser = null;
    },
  };

  const err = { code: 'auth/user-token-expired' };
  await Promise.all([
    handleAuthBackgroundSyncError(authMock, err),
    handleAuthBackgroundSyncError(authMock, err),
  ]);
  assert.equal(signOutCalls, 1);
});
