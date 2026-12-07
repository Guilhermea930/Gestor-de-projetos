export type AuthSyncErrorClassification = 'transient' | 'session_invalidated' | 'other';

export interface AuthResilienceCallbacks {
  onSessionInvalidated?: (message: string, code: string | null) => void;
  onTransientNetworkError?: (code: string | null) => void;
}

export interface AuthPersistenceManagerLike {
  fullUserKey?: string;
  boundEventHandler?: (...args: unknown[]) => unknown;
  persistence?: {
    _addListener?: (key: string, listener: (...args: unknown[]) => unknown) => void;
    _removeListener?: (key: string, listener: (...args: unknown[]) => unknown) => void;
  };
}

export interface AuthLike {
  currentUser: unknown | null;
  signOut: () => Promise<void>;
  _onStorageEvent?: (...args: unknown[]) => Promise<void>;
  persistenceManager?: AuthPersistenceManagerLike;
}

const SESSION_INVALIDATED_CODES = new Set([
  'auth/user-token-expired',
  'auth/invalid-user-token',
  'auth/invalid-refresh-token',
  'auth/user-disabled',
  'auth/user-not-found',
  'auth/token-expired',
]);

const TRANSIENT_AUTH_CODES = new Set([
  'auth/network-request-failed',
  'auth/too-many-requests',
  'auth/timeout',
]);

const wrappedInstances = new WeakSet<object>();
let activeCallbacks: AuthResilienceCallbacks | null = null;
let pendingSignOutPromise: Promise<void> | null = null;

export function setAuthResilienceCallbacks(callbacks: AuthResilienceCallbacks | null): void {
  activeCallbacks = callbacks;
}

export function extractFirebaseAuthErrorCode(err: unknown): string | null {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const rawCode = (err as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.trim()) {
      const normalized = rawCode.trim();
      return normalized.startsWith('auth/') ? normalized : `auth/${normalized}`;
    }
  }
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const match = msg.match(/\b(auth\/[a-z0-9-]+)\b/i);
  return match ? match[1].toLowerCase() : null;
}

export function classifyAuthSyncError(err: unknown): AuthSyncErrorClassification {
  const code = extractFirebaseAuthErrorCode(err);
  if (code && SESSION_INVALIDATED_CODES.has(code)) {
    return 'session_invalidated';
  }
  if (code && TRANSIENT_AUTH_CODES.has(code)) {
    return 'transient';
  }

  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as { name?: unknown }).name)
      : '';
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message?: unknown }).message)
          : '';

  if (
    name === 'AbortError' ||
    /failed to fetch|networkerror|load failed|network request failed|internet disconnected/i.test(msg)
  ) {
    return 'transient';
  }

  return 'other';
}

export function isFirebaseAuthStorageSyncFailure(reason: unknown): boolean {
  if (!reason || (typeof reason !== 'object' && typeof reason !== 'string')) {
    return false;
  }

  const stack =
    typeof reason === 'object' && reason !== null && 'stack' in reason
      ? String((reason as { stack?: unknown }).stack ?? '')
      : '';
  const code = extractFirebaseAuthErrorCode(reason);

  const hasStorageSyncStack =
    stack.includes('_onStorageEvent') ||
    (stack.includes('requestStsToken') &&
      (stack.includes('_logoutIfInvalidated') || stack.includes('firebase_auth') || stack.includes('@firebase/auth')));

  if (!hasStorageSyncStack) {
    return false;
  }

  if (code) {
    return true;
  }

  return classifyAuthSyncError(reason) === 'transient';
}

export async function handleAuthBackgroundSyncError(
  authInstance: Pick<AuthLike, 'currentUser' | 'signOut'>,
  err: unknown,
  overrideCallbacks?: AuthResilienceCallbacks
): Promise<AuthSyncErrorClassification> {
  const classification = classifyAuthSyncError(err);
  const code = extractFirebaseAuthErrorCode(err);
  const callbacks = overrideCallbacks ?? activeCallbacks;

  if (classification === 'session_invalidated') {
    console.warn(
      `[MainProject][Auth] Sessão invalidada durante sincronização em segundo plano (${code ?? 'desconhecido'}). Encerrando sessão local.`
    );
    if (authInstance.currentUser) {
      if (!pendingSignOutPromise) {
        pendingSignOutPromise = Promise.resolve(authInstance.signOut())
          .catch(() => {})
          .finally(() => {
            pendingSignOutPromise = null;
          });
      }
      await pendingSignOutPromise;
    }
    callbacks?.onSessionInvalidated?.(
      'Sua sessão expirou ou foi encerrada em outra aba. Faça login novamente.',
      code
    );
    return classification;
  }

  if (classification === 'transient') {
    console.warn(
      `[MainProject][Auth] Falha temporária de rede ao sincronizar token em segundo plano (${code ?? 'rede'}). Mantendo sessão atual.`
    );
    callbacks?.onTransientNetworkError?.(code);
    return classification;
  }

  console.warn(
    `[MainProject][Auth] Erro não crítico na sincronização de armazenamento do Auth (${code ?? 'desconhecido'}).`,
    err
  );
  return classification;
}

export function installAuthStorageEventGuard(
  authInstance: AuthLike,
  callbacks?: AuthResilienceCallbacks
): boolean {
  if (!authInstance || typeof authInstance._onStorageEvent !== 'function') {
    return false;
  }
  if (wrappedInstances.has(authInstance)) {
    return true;
  }

  const originalOnStorageEvent = authInstance._onStorageEvent;
  const safeOnStorageEvent = async function (this: AuthLike, ...args: unknown[]): Promise<void> {
    try {
      await originalOnStorageEvent.apply(this, args);
    } catch (err) {
      await handleAuthBackgroundSyncError(this, err, callbacks);
    }
  };

  authInstance._onStorageEvent = safeOnStorageEvent;
  wrappedInstances.add(authInstance);

  // If PersistenceUserManager was already constructed before the guard attached,
  // rebind its registered listener so it invokes safeOnStorageEvent.
  const pm = authInstance.persistenceManager;
  if (
    pm &&
    pm.fullUserKey &&
    pm.boundEventHandler &&
    pm.persistence &&
    typeof pm.persistence._removeListener === 'function' &&
    typeof pm.persistence._addListener === 'function'
  ) {
    try {
      pm.persistence._removeListener(pm.fullUserKey, pm.boundEventHandler);
      const rebound = safeOnStorageEvent.bind(authInstance);
      pm.boundEventHandler = rebound;
      pm.persistence._addListener(pm.fullUserKey, rebound);
    } catch {
      // Ignore listener rebind errors on unsupported/closing persistence adapters
    }
  }

  return true;
}

export function installAuthUnhandledRejectionGuard(
  authInstance: Pick<AuthLike, 'currentUser' | 'signOut'>,
  callbacks?: AuthResilienceCallbacks
): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    if (!isFirebaseAuthStorageSyncFailure(event.reason)) {
      return;
    }
    event.preventDefault();
    void handleAuthBackgroundSyncError(authInstance, event.reason, callbacks);
  };

  window.addEventListener('unhandledrejection', onUnhandledRejection);
  return () => {
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
}
