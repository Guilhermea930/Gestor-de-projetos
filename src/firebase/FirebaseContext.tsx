import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  isSignInWithEmailLink,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from './config';
import {
  classifyAuthSyncError,
  installAuthStorageEventGuard,
  installAuthUnhandledRejectionGuard,
  setAuthResilienceCallbacks,
  type AuthLike,
} from './authResilience';
import {
  buildInviteAccessUrl,
  parseInviteContextFromUrl,
  sanitizeFirebaseEmailLinkUrl,
  stripInviteQueryParamsFromUrl,
  type InviteLinkContext,
} from '../domain/inviteLink';

function mapFirebaseAuthError(err: unknown): string | null {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
    return null;
  }
  if (code === 'auth/tenant-id-mismatch' || msg.includes('tenant-id-mismatch')) {
    return 'Este link de convite contém um identificador incompatível com o projeto. Solicite ao Gestor ou SuperAdmin o reenvio do convite atualizado.';
  }
  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return 'O login por e-mail e senha precisa ser ativado no Console do Firebase (Authentication > Sign-in method > E-mail/senha).';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    msg.includes('invalid-credential')
  ) {
    return 'E-mail ou senha incorretos.';
  }
  if (code === 'auth/email-already-in-use' || msg.includes('email-already-in-use')) {
    return 'Já existe uma conta cadastrada com este e-mail. Use a aba "Já tenho conta" para entrar.';
  }
  if (code === 'auth/weak-password' || msg.includes('weak-password')) {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (code === 'auth/invalid-email' || msg.includes('invalid-email')) {
    return 'Informe um endereço de e-mail válido.';
  }
  if (code === 'auth/invalid-action-code' || msg.includes('invalid-action-code')) {
    return 'Este link de convite expirou ou já foi utilizado. Solicite um novo envio ao gestor ou entre com e-mail e senha.';
  }
  if (code === 'auth/too-many-requests' || msg.includes('too-many-requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
  }
  if (code === 'auth/quota-exceeded' || msg.includes('quota-exceeded')) {
    return 'Cota diária de envio de e-mails do Firebase atingida. Entre criando uma senha para o e-mail convidado.';
  }
  if (
    code === 'auth/unauthorized-continue-uri' ||
    code === 'auth/unauthorized-domain' ||
    msg.includes('unauthorized-continue-uri') ||
    msg.includes('unauthorized-domain')
  ) {
    const host =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : '';
    return host
      ? `Adicione o domínio "${host}" em Authentication > Settings > Domínios autorizados no Console do Firebase.`
      : 'Domínio atual não autorizado no Firebase Auth.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
    return 'Falha de conexão com o Firebase. Verifique sua internet e tente novamente.';
  }
  if (code && !msg.includes(code)) {
    return `[${code}] ${msg || 'Não foi possível concluir a autenticação.'}`;
  }
  return msg || 'Não foi possível concluir a autenticação.';
}

interface FirebaseContextValue {
  firebaseUser: FirebaseUser | null;
  emailVerified: boolean;
  authReady: boolean;
  isOffline: boolean;
  authError: string | null;
  authNotice: string | null;
  isSigningIn: boolean;
  isRefreshingAuth: boolean;
  pendingEmailLink: boolean;
  inviteContext: InviteLinkContext | null;
  clearAuthFeedback: () => void;
  dismissInviteContext: () => void;
  clearPendingEmailLink: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  completeEmailLinkSignIn: (email: string) => Promise<void>;
  requestEmailAccessLink: (email: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isRefreshingAuth, setIsRefreshingAuth] = useState(false);
  const [pendingEmailLink, setPendingEmailLink] = useState(false);
  const [inviteContext, setInviteContext] = useState<InviteLinkContext | null>(() => {
    if (typeof window === 'undefined') return null;
    const parsed = parseInviteContextFromUrl(window.location.href);
    const savedEmail = window.localStorage.getItem('mp_pending_email_link')?.trim().toLowerCase() ?? '';
    if (!parsed && !savedEmail) return null;
    if (parsed) {
      return {
        ...parsed,
        email: parsed.email || savedEmail,
      };
    }
    return null;
  });
  const sanitizedEmailLinkRef = useRef<string | null>(null);

  useEffect(() => {
    void testConnection().then((online) => setIsOffline(!online));

    const detectEmailLinkOnLoad = () => {
      if (typeof window === 'undefined') return;
      const sanitizedUrl = sanitizeFirebaseEmailLinkUrl(window.location.href);
      if (sanitizedUrl !== window.location.href) {
        try {
          const parsedClean = new URL(sanitizedUrl);
          window.history.replaceState(
            {},
            document.title,
            `${parsedClean.pathname}${parsedClean.search}${parsedClean.hash}`
          );
        } catch {
          // ignore history update failures
        }
      }

      if (!isSignInWithEmailLink(auth, sanitizedUrl)) return;

      sanitizedEmailLinkRef.current = sanitizedUrl;
      const parsed = parseInviteContextFromUrl(sanitizedUrl);
      const savedEmail =
        window.localStorage.getItem('mp_pending_email_link')?.trim().toLowerCase() ?? '';
      if (parsed) {
        setInviteContext({
          ...parsed,
          email: parsed.email || savedEmail,
          isEmailSignInLink: true,
        });
      }
      setPendingEmailLink(true);
    };

    detectEmailLinkOnLoad();

    installAuthStorageEventGuard(auth as unknown as AuthLike);
    setAuthResilienceCallbacks({
      onSessionInvalidated: (message) => {
        setAuthError(null);
        setAuthNotice(message);
        setFirebaseUser(null);
        setEmailVerified(false);
        setAuthReady(true);
      },
      onTransientNetworkError: () => {
        setIsOffline(true);
      },
    });
    const uninstallRejectionGuard = installAuthUnhandledRejectionGuard(
      auth as unknown as AuthLike
    );

    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        setFirebaseUser(user);
        setEmailVerified(Boolean(user?.emailVerified));
        setAuthReady(true);
      },
      (err) => {
        const mapped = mapFirebaseAuthError(err);
        if (mapped) setAuthError(mapped);
        setAuthReady(true);
      }
    );
    return () => {
      unsubscribe();
      uninstallRejectionGuard();
      setAuthResilienceCallbacks(null);
    };
  }, []);

  const clearAuthFeedback = () => {
    setAuthError(null);
    setAuthNotice(null);
  };

  const dismissInviteContext = () => {
    setInviteContext(null);
    setPendingEmailLink(false);
    sanitizedEmailLinkRef.current = null;
    if (typeof window !== 'undefined') {
      const cleanPath = stripInviteQueryParamsFromUrl(window.location.href);
      window.history.replaceState({}, document.title, cleanPath);
    }
  };

  const clearPendingEmailLink = () => {
    clearAuthFeedback();
    setPendingEmailLink(false);
    sanitizedEmailLinkRef.current = null;
  };

  const completeEmailLinkSignIn = async (email: string) => {
    clearAuthFeedback();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setAuthError('Informe o e-mail que recebeu o link de convite.');
      return;
    }
    const rawHref =
      sanitizedEmailLinkRef.current ??
      (typeof window !== 'undefined' ? sanitizeFirebaseEmailLinkUrl(window.location.href) : '');
    const cleanedHref = sanitizeFirebaseEmailLinkUrl(rawHref);
    setIsSigningIn(true);
    try {
      const cred = await signInWithEmailLink(auth, cleanEmail, cleanedHref);
      window.localStorage.removeItem('mp_pending_email_link');
      window.history.replaceState(
        {},
        document.title,
        stripInviteQueryParamsFromUrl(window.location.href)
      );
      sanitizedEmailLinkRef.current = null;
      setFirebaseUser(cred.user);
      setEmailVerified(cred.user.emailVerified);
      setPendingEmailLink(false);
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setAuthError(mapped);
    } finally {
      setIsSigningIn(false);
    }
  };

  const requestEmailAccessLink = async (email: string) => {
    clearAuthFeedback();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setAuthError('Informe seu e-mail para receber o link de acesso.');
      return;
    }
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://mainproject.app';
    const configuredPublicOrigin = (
      import.meta as { env?: Record<string, string | undefined> }
    ).env?.VITE_PUBLIC_APP_URL;
    const actionUrl = buildInviteAccessUrl({
      origin,
      email: cleanEmail,
      tenantId: inviteContext?.tenantId ?? '',
      tenantName: inviteContext?.tenantName ?? '',
      configuredPublicOrigin,
    });
    setIsSigningIn(true);
    try {
      await sendSignInLinkToEmail(auth, cleanEmail, {
        url: actionUrl,
        handleCodeInApp: true,
      });
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('mp_pending_email_link', cleanEmail);
      }
      setAuthNotice(
        `Enviamos um link de acesso direto para ${cleanEmail}. Abra o e-mail recebido para aceitar o convite e entrar.`
      );
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setAuthError(mapped);
    } finally {
      setIsSigningIn(false);
    }
  };

  const signInWithGoogle = async () => {
    clearAuthFeedback();
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setAuthError(mapped);
    } finally {
      setIsSigningIn(false);
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    clearAuthFeedback();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('Informe e-mail e senha para entrar.');
      return;
    }
    setIsSigningIn(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      setEmailVerified(cred.user.emailVerified);
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setAuthError(mapped);
    } finally {
      setIsSigningIn(false);
    }
  };

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    clearAuthFeedback();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (!cleanName) {
      setAuthError('Informe seu nome completo.');
      return;
    }
    if (!cleanEmail || password.length < 6) {
      setAuthError('Informe um e-mail válido e senha com pelo menos 6 caracteres.');
      return;
    }
    setIsSigningIn(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: cleanName.slice(0, 120) });
      setFirebaseUser(auth.currentUser);
      setEmailVerified(cred.user.emailVerified);
      try {
        await sendEmailVerification(cred.user);
        setAuthNotice('Conta criada! Enviamos um link de confirmação para o seu e-mail (confira também o spam).');
      } catch (verifyErr) {
        const mappedVerify = mapFirebaseAuthError(verifyErr);
        setAuthError(
          mappedVerify
            ? `Conta criada, mas houve erro ao enviar o e-mail de confirmação: ${mappedVerify}`
            : 'Conta criada, mas não foi possível enviar o e-mail de confirmação agora. Clique em "Reenviar link".'
        );
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setAuthError(mapped);
    } finally {
      setIsSigningIn(false);
    }
  };

  const sendPasswordReset = async (email: string) => {
    clearAuthFeedback();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError('Digite seu e-mail acima para receber o link de redefinição de senha.');
      return;
    }
    setIsSigningIn(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthNotice(`Enviamos um e-mail de redefinição de senha para ${cleanEmail}.`);
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setAuthError(mapped);
    } finally {
      setIsSigningIn(false);
    }
  };

  const resendVerificationEmail = async () => {
    clearAuthFeedback();
    if (!auth.currentUser) return;
    setIsRefreshingAuth(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthNotice('Novo e-mail de verificação enviado. Confira sua caixa de entrada e spam.');
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setAuthError(mapped);
    } finally {
      setIsRefreshingAuth(false);
    }
  };

  const refreshAuthUser = async () => {
    clearAuthFeedback();
    if (!auth.currentUser) return;
    setIsRefreshingAuth(true);
    try {
      await reload(auth.currentUser);
      await auth.currentUser.getIdToken(true);
      setFirebaseUser(auth.currentUser);
      setEmailVerified(auth.currentUser.emailVerified);
      if (!auth.currentUser.emailVerified) {
        setAuthError('Seu e-mail ainda não foi confirmado. Abra o link enviado para sua caixa de entrada.');
      }
    } catch (err) {
      if (classifyAuthSyncError(err) === 'session_invalidated') {
        await signOut(auth).catch(() => {});
        setAuthError(null);
        setAuthNotice('Sua sessão expirou ou foi encerrada. Faça login novamente.');
      } else {
        const mapped = mapFirebaseAuthError(err);
        if (mapped) setAuthError(mapped);
      }
    } finally {
      setIsRefreshingAuth(false);
    }
  };

  const signOutUser = async () => {
    clearAuthFeedback();
    await signOut(auth);
  };

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        emailVerified,
        authReady,
        isOffline,
        authError,
        authNotice,
        isSigningIn,
        isRefreshingAuth,
        pendingEmailLink,
        inviteContext,
        clearAuthFeedback,
        dismissInviteContext,
        clearPendingEmailLink,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        completeEmailLinkSignIn,
        requestEmailAccessLink,
        sendPasswordReset,
        resendVerificationEmail,
        refreshAuthUser,
        signOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
