import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { InviteLinkContext } from '../domain/inviteLink';

interface SignInScreenProps {
  isSigningIn: boolean;
  pendingEmailLink: boolean;
  inviteContext?: InviteLinkContext | null;
  authError: string | null;
  authNotice: string | null;
  onClearFeedback: () => void;
  onDismissInvite?: () => void;
  onSwitchToPasswordInvite?: () => void;
  onGoogleSignIn: () => void;
  onEmailSignIn: (email: string, password: string) => void;
  onEmailSignUp: (name: string, email: string, password: string) => void;
  onCompleteEmailLink: (email: string) => void;
  onRequestEmailAccessLink?: (email: string) => void;
  onPasswordReset: (email: string) => void;
}

export function SignInScreen({
  isSigningIn,
  pendingEmailLink,
  inviteContext = null,
  authError,
  authNotice,
  onClearFeedback,
  onDismissInvite,
  onSwitchToPasswordInvite,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onCompleteEmailLink,
  onRequestEmailAccessLink,
  onPasswordReset,
}: SignInScreenProps) {
  const isInviteFlow = Boolean(pendingEmailLink || inviteContext?.tenantId);
  const [mode, setMode] = useState<'login' | 'signup'>(
    inviteContext?.tenantId && !pendingEmailLink ? 'signup' : 'login'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState(inviteContext?.email ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (inviteContext?.email) {
      setEmail((prev) => prev || inviteContext.email);
    }
  }, [inviteContext?.email]);

  useEffect(() => {
    if (!pendingEmailLink && inviteContext?.tenantId) {
      setMode('signup');
    }
  }, [pendingEmailLink, inviteContext?.tenantId]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (pendingEmailLink) {
      onCompleteEmailLink(email);
      return;
    }
    if (mode === 'login') {
      onEmailSignIn(email, password);
    } else {
      onEmailSignUp(name, email, password);
    }
  };

  if (pendingEmailLink) {
    return (
      <div
        data-testid="invite-email-link-screen"
        className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-6"
      >
        <div className="w-full max-w-[440px] bg-white border border-[#E4E6EB] rounded-[2px] p-7 space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 bg-[#2563EB] text-white text-sm font-bold flex items-center justify-center rounded-[2px] tracking-tight shrink-0">
              MP
            </span>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wide text-[#2563EB] font-semibold">
                Aceite de convite ao ambiente
              </div>
              <h1 className="text-[17px] font-semibold text-[#111827] leading-tight">
                {inviteContext?.tenantName
                  ? `Entrar em ${inviteContext.tenantName}`
                  : 'Aceitar convite de acesso'}
              </h1>
              <p className="text-[12px] text-[#6B7280] mt-0.5">
                Confirme seu e-mail para validar o acesso e iniciar no MainProject.
              </p>
            </div>
          </div>

          {authError && (
            <div className="px-3 py-2 bg-[#FEF2F2] border border-[#FECACA] rounded-[2px] text-[12px] text-[#991B1B]">
              {authError}
            </div>
          )}

          {authNotice && (
            <div className="px-3 py-2 bg-[#EFF6FF] border border-[#BFDBFE] rounded-[2px] text-[12px] text-[#1E40AF]">
              {authNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="invite-link-email"
                className="block text-[11px] font-medium text-[#374151] mb-1"
              >
                E-mail convidado
              </label>
              <input
                id="invite-link-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com.br"
                autoComplete="email"
                maxLength={200}
                className="w-full px-3 py-2 text-[13px] border border-[#D1D5DB] rounded-[2px] bg-white focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <button
              type="submit"
              disabled={isSigningIn}
              data-testid="accept-invite-start-btn"
              className="w-full py-2.5 px-4 bg-[#18191C] hover:bg-[#2C2E33] disabled:opacity-60 text-white text-[13px] font-medium rounded-[2px] flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSigningIn ? 'Validando acesso...' : 'Aceitar convite e iniciar'}</span>
            </button>
          </form>

          {(onSwitchToPasswordInvite || onDismissInvite) && (
            <div className="pt-1 border-t border-[#E4E6EB] text-center">
              <button
                type="button"
                onClick={onSwitchToPasswordInvite ?? onDismissInvite}
                className="text-[11px] text-[#6B7280] hover:text-[#111827] underline cursor-pointer"
              >
                Prefiro entrar definindo ou usando senha
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={isInviteFlow ? 'tenant-invite-acceptance-screen' : 'signin-screen'}
      className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-6"
    >
      <div className="w-full max-w-[440px] bg-white border border-[#E4E6EB] rounded-[2px] p-7 space-y-5">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 bg-[#2563EB] text-white text-sm font-bold flex items-center justify-center rounded-[2px] tracking-tight shrink-0">
            MP
          </span>
          <div>
            {isInviteFlow && (
              <div className="text-[11px] font-mono uppercase tracking-wide text-[#2563EB] font-semibold">
                Convite para o ambiente
              </div>
            )}
            <h1 className="text-[17px] font-semibold text-[#111827] leading-tight">
              {isInviteFlow
                ? inviteContext?.tenantName || 'Aceite de acesso ao MainProject'
                : 'MainProject'}
            </h1>
            <p className="text-[12px] text-[#6B7280]">
              {isInviteFlow
                ? 'Aceite o convite usando qualquer e-mail corporativo ou pessoal para iniciar.'
                : 'Gestão hierárquica de projetos, cronogramas e equipes'}
            </p>
          </div>
        </div>

        <div className="flex border border-[#E4E6EB] rounded-[2px] bg-[#F8F9FB] p-0.5">
          {isInviteFlow ? (
            <>
              <button
                type="button"
                data-testid="auth-mode-signup"
                onClick={() => {
                  setMode('signup');
                  onClearFeedback();
                }}
                className={`flex-1 py-1.5 text-[12px] font-medium rounded-[2px] cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white text-[#111827] border border-[#E4E6EB]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Primeiro acesso
              </button>
              <button
                type="button"
                data-testid="auth-mode-login"
                onClick={() => {
                  setMode('login');
                  onClearFeedback();
                }}
                className={`flex-1 py-1.5 text-[12px] font-medium rounded-[2px] cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-[#111827] border border-[#E4E6EB]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Já tenho senha
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                data-testid="auth-mode-login"
                onClick={() => {
                  setMode('login');
                  onClearFeedback();
                }}
                className={`flex-1 py-1.5 text-[12px] font-medium rounded-[2px] cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-[#111827] border border-[#E4E6EB]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                data-testid="auth-mode-signup"
                onClick={() => {
                  setMode('signup');
                  onClearFeedback();
                }}
                className={`flex-1 py-1.5 text-[12px] font-medium rounded-[2px] cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white text-[#111827] border border-[#E4E6EB]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Criar conta
              </button>
            </>
          )}
        </div>

        {authError && (
          <div className="px-3 py-2 bg-[#FEF2F2] border border-[#FECACA] rounded-[2px] text-[12px] text-[#991B1B]">
            {authError}
          </div>
        )}

        {authNotice && (
          <div className="px-3 py-2 bg-[#EFF6FF] border border-[#BFDBFE] rounded-[2px] text-[12px] text-[#1E40AF]">
            {authNotice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-[11px] font-medium text-[#374151] mb-1">
                Nome completo
              </label>
              <input
                type="text"
                data-testid="auth-name-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome"
                maxLength={120}
                className="w-full px-3 py-2 text-[13px] border border-[#D1D5DB] rounded-[2px] bg-white focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-[#374151] mb-1">
              {isInviteFlow ? 'E-mail convidado' : 'E-mail'}
            </label>
            <input
              type="email"
              data-testid="auth-email-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@empresa.com"
              autoComplete="email"
              maxLength={200}
              className="w-full px-3 py-2 text-[13px] border border-[#D1D5DB] rounded-[2px] bg-white focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-medium text-[#374151]">
                {isInviteFlow && mode === 'signup' ? 'Defina uma senha de acesso' : 'Senha'}
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  data-testid="forgot-password-btn"
                  disabled={isSigningIn}
                  onClick={() => onPasswordReset(email)}
                  className="text-[11px] text-[#2563EB] hover:underline cursor-pointer"
                >
                  Esqueci minha senha
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                data-testid="auth-password-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Mínimo 6 caracteres' : 'Sua senha'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                className="w-full px-3 py-2 pr-9 text-[13px] border border-[#D1D5DB] rounded-[2px] bg-white focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            data-testid="email-signin-btn"
            disabled={isSigningIn}
            className="w-full py-2.5 px-4 bg-[#18191C] hover:bg-[#2C2E33] disabled:opacity-60 text-white text-[13px] font-medium rounded-[2px] flex items-center justify-center gap-2 cursor-pointer"
          >
            {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            <span>
              {isSigningIn
                ? 'Conectando...'
                : isInviteFlow
                  ? mode === 'login'
                    ? 'Aceitar convite e entrar'
                    : 'Aceitar convite e criar acesso'
                  : mode === 'login'
                    ? 'Entrar com e-mail e senha'
                    : 'Criar conta com e-mail'}
            </span>
          </button>
        </form>

        {isInviteFlow && onRequestEmailAccessLink && (
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => onRequestEmailAccessLink(email)}
            data-testid="request-email-access-link-btn"
            className="w-full py-2 px-3 border border-[#D1D5DB] bg-[#F9FAFB] hover:bg-[#F3F4F6] disabled:opacity-60 text-[#111827] text-[12px] font-medium rounded-[2px] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Receber link de acesso direto no e-mail (sem senha)</span>
          </button>
        )}

        {isInviteFlow ? (
          <div className="pt-2 border-t border-[#E4E6EB] flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
            <button
              type="button"
              data-testid="google-signin-btn"
              disabled={isSigningIn}
              onClick={onGoogleSignIn}
              className="hover:text-[#111827] underline cursor-pointer disabled:opacity-60"
            >
              Ou entrar com conta Google
            </button>
            {onDismissInvite && (
              <button
                type="button"
                onClick={onDismissInvite}
                className="hover:text-[#111827] cursor-pointer"
              >
                Login padrão
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 text-[11px] text-[#9CA3AF]">
              <div className="flex-1 h-px bg-[#E4E6EB]" />
              <span>ou</span>
              <div className="flex-1 h-px bg-[#E4E6EB]" />
            </div>

            <button
              type="button"
              data-testid="google-signin-btn"
              disabled={isSigningIn}
              onClick={onGoogleSignIn}
              className="w-full py-2.5 px-4 border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] disabled:opacity-60 text-[#111827] text-[13px] font-medium rounded-[2px] flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
              <span>Entrar com conta Google</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

interface InviteAccountMismatchScreenProps {
  currentEmail: string;
  invitedEmail: string;
  tenantName?: string;
  onSwitchAccount: () => void;
  onContinueCurrent: () => void;
}

export function InviteAccountMismatchScreen({
  currentEmail,
  invitedEmail,
  tenantName,
  onSwitchAccount,
  onContinueCurrent,
}: InviteAccountMismatchScreenProps) {
  return (
    <div
      data-testid="invite-account-mismatch-screen"
      className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-6"
    >
      <div className="w-full max-w-[460px] bg-white border border-[#E4E6EB] rounded-[2px] p-7 space-y-5">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] flex items-center justify-center rounded-[2px] shrink-0">
            <MailCheck className="w-4 h-4" />
          </span>
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wide text-[#2563EB] font-semibold">
              Convite para outra conta
            </div>
            <h1 className="text-[16px] font-semibold text-[#111827]">
              {tenantName ? `Convite para ${tenantName}` : 'Aceitar convite de acesso'}
            </h1>
          </div>
        </div>

        <p className="text-[13px] text-[#374151] leading-relaxed">
          Este link de convite foi enviado para{' '}
          <strong className="font-medium text-[#111827]">{invitedEmail}</strong>, mas você está conectado neste navegador como{' '}
          <strong className="font-medium text-[#111827]">{currentEmail}</strong>.
        </p>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onSwitchAccount}
            className="px-3.5 py-2 text-[12px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Trocar para {invitedEmail}</span>
          </button>
          <button
            type="button"
            onClick={onContinueCurrent}
            className="px-3.5 py-2 text-[12px] border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] rounded-[2px] cursor-pointer"
          >
            Continuar na conta atual
          </button>
        </div>
      </div>
    </div>
  );
}

interface VerifyEmailScreenProps {
  email: string;
  isChecking: boolean;
  authError: string | null;
  authNotice: string | null;
  onCheckVerified: () => void;
  onResend: () => void;
  onSignOut: () => void;
}

export function VerifyEmailScreen({
  email,
  isChecking,
  authError,
  authNotice,
  onCheckVerified,
  onResend,
  onSignOut,
}: VerifyEmailScreenProps) {
  return (
    <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-6">
      <div className="w-full max-w-[460px] bg-white border border-[#E4E6EB] rounded-[2px] p-7 space-y-5">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] flex items-center justify-center rounded-[2px] shrink-0">
            <MailCheck className="w-4 h-4" />
          </span>
          <div>
            <h1 className="text-[16px] font-semibold text-[#111827]">
              Confirme seu e-mail para continuar
            </h1>
            <p className="text-[12px] font-mono text-[#6B7280]">{email}</p>
          </div>
        </div>

        <p className="text-[13px] text-[#374151] leading-relaxed">
          Para proteger o acesso aos ambientes e convites do MainProject, enviamos um link de verificação para{' '}
          <strong className="font-medium text-[#111827]">{email}</strong>. Abra o link na sua caixa de entrada (ou pasta de spam) e clique em confirmar abaixo.
        </p>

        {authError && (
          <div className="px-3 py-2 bg-[#FEF2F2] border border-[#FECACA] rounded-[2px] text-[12px] text-[#991B1B]">
            {authError}
          </div>
        )}

        {authNotice && (
          <div className="px-3 py-2 bg-[#EFF6FF] border border-[#BFDBFE] rounded-[2px] text-[12px] text-[#1E40AF]">
            {authNotice}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={isChecking}
            onClick={onCheckVerified}
            className="px-3.5 py-2 text-[12px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] disabled:opacity-60 rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isChecking ? 'Verificando...' : 'Já confirmei meu e-mail'}</span>
          </button>

          <button
            type="button"
            disabled={isChecking}
            onClick={onResend}
            className="px-3.5 py-2 text-[12px] border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-60 rounded-[2px] cursor-pointer"
          >
            Reenviar link
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="px-3.5 py-2 text-[12px] border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Trocar conta</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface PendingInviteScreenProps {
  email: string;
  isChecking: boolean;
  onRetry: () => void;
  onSignOut: () => void;
}

export function PendingInviteScreen({
  email,
  isChecking,
  onRetry,
  onSignOut,
}: PendingInviteScreenProps) {
  return (
    <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-6">
      <div className="w-full max-w-[460px] bg-white border border-[#E4E6EB] rounded-[2px] p-7 space-y-5">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center rounded-[2px] shrink-0">
            MP
          </span>
          <div>
            <h1 className="text-[16px] font-semibold text-[#111827]">
              Nenhum ambiente associado a este e-mail
            </h1>
            <p className="text-[12px] font-mono text-[#6B7280]">{email}</p>
          </div>
        </div>

        <p className="text-[13px] text-[#374151] leading-relaxed">
          Peça ao Gestor ou SuperAdmin do MainProject para enviar um convite para{' '}
          <strong className="font-medium text-[#111827]">{email}</strong>. Assim que o convite for registrado, clique em verificar novamente.
        </p>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={isChecking}
            onClick={onRetry}
            className="px-3.5 py-2 text-[12px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] disabled:opacity-60 rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isChecking ? 'Verificando...' : 'Verificar convite'}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="px-3.5 py-2 text-[12px] border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Trocar conta</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface SuspendedAccessScreenProps {
  email: string;
  tenantName?: string;
  otherActiveTenants?: { id: string; name: string }[];
  isChecking: boolean;
  onSelectTenant?: (tenantId: string) => void;
  onRetry: () => void;
  onSignOut: () => void;
}

export function SuspendedAccessScreen({
  email,
  tenantName,
  otherActiveTenants = [],
  isChecking,
  onSelectTenant,
  onRetry,
  onSignOut,
}: SuspendedAccessScreenProps) {
  return (
    <div
      data-testid="suspended-access-screen"
      className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-6"
    >
      <div className="w-full max-w-[480px] bg-white border border-[#FECACA] rounded-[2px] p-7 space-y-5">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-bold flex items-center justify-center rounded-[2px] shrink-0">
            MP
          </span>
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wide text-[#B91C1C] font-semibold">
              Usuário Inativo
            </div>
            <h1 className="text-[16px] font-semibold text-[#111827]">
              {tenantName
                ? `Acesso inativado em ${tenantName}`
                : 'Acesso inativado neste ambiente'}
            </h1>
            <p className="text-[12px] font-mono text-[#6B7280]">{email}</p>
          </div>
        </div>

        <p className="text-[13px] text-[#374151] leading-relaxed">
          Seu usuário foi marcado como <strong>inativo</strong> pelo Gestor ou SuperAdmin. Enquanto estiver inativo, o acesso aos projetos e tarefas deste ambiente permanece bloqueado e sua licença fica disponível para a equipe.
        </p>

        {otherActiveTenants.length > 0 && onSelectTenant && (
          <div className="pt-2 border-t border-[#E4E6EB] space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
              Outros ambientes ativos
            </div>
            <div className="flex flex-wrap gap-2">
              {otherActiveTenants.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTenant(t.id)}
                  className="px-3 py-1.5 text-[12px] font-medium bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] hover:bg-[#DBEAFE] rounded-[2px] cursor-pointer"
                >
                  Acessar {t.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={isChecking}
            onClick={onRetry}
            className="px-3.5 py-2 text-[12px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] disabled:opacity-60 rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isChecking ? 'Verificando...' : 'Verificar reativação'}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="px-3.5 py-2 text-[12px] border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Trocar conta</span>
          </button>
        </div>
      </div>
    </div>
  );
}
