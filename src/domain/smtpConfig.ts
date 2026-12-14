export type EmailProviderKind = 'smtp' | 'none';

export interface GmailSmtpConfiguration {
  configured: boolean;
  provider: EmailProviderKind;
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  user: string;
  pass: string;
  fromAddress: string | null;
  missingVars: string[];
}

function stripOuterQuotes(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function resolveGmailSmtpConfiguration(
  env: Record<string, string | undefined>
): GmailSmtpConfiguration {
  const host = stripOuterQuotes(env.SMTP_HOST);
  const rawPort = stripOuterQuotes(env.SMTP_PORT);
  const rawSecure = stripOuterQuotes(env.SMTP_SECURE).toLowerCase();
  const user = stripOuterQuotes(env.SMTP_USER);
  const rawPass = stripOuterQuotes(env.SMTP_PASS);
  const rawFrom = stripOuterQuotes(env.EMAIL_FROM);

  const missingVars: string[] = [];
  if (!host) missingVars.push('SMTP_HOST');
  if (!user) missingVars.push('SMTP_USER');
  if (!rawPass) missingVars.push('SMTP_PASS');

  const parsedPort = rawPort ? Number(rawPort) : 587;
  const port =
    Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
      ? parsedPort
      : 587;

  // Gmail SMTP port rules:
  // - 465 uses implicit TLS (secure: true)
  // - 587 uses STARTTLS (secure: false, requireTLS: true)
  const secure = port === 465 ? true : port === 587 ? false : rawSecure === 'true';
  const requireTLS = port === 587 ? true : !secure;

  // Google App Passwords are often copied as 4 space-separated 4-char blocks.
  const pass = host.toLowerCase().includes('gmail.com')
    ? rawPass.replace(/\s+/g, '')
    : rawPass;

  const configured = missingVars.length === 0;

  let fromAddress: string | null = null;
  if (configured) {
    const looksLikeExamplePlaceholder =
      !rawFrom ||
      rawFrom.toLowerCase().includes('no-reply@example.com') ||
      rawFrom.toLowerCase().includes('seu-email@gmail.com');
    fromAddress = looksLikeExamplePlaceholder ? `MainProject <${user}>` : rawFrom;
  }

  return {
    configured,
    provider: configured ? 'smtp' : 'none',
    host,
    port,
    secure,
    requireTLS,
    user,
    pass,
    fromAddress,
    missingVars,
  };
}

export function formatGmailSmtpErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const responseCode =
    typeof err === 'object' && err !== null && 'responseCode' in err
      ? Number((err as { responseCode?: unknown }).responseCode)
      : 0;
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (
    code === 'EAUTH' ||
    responseCode === 535 ||
    lower.includes('username and password not accepted') ||
    lower.includes('application-specific password') ||
    lower.includes('invalid login')
  ) {
    return 'Falha de autenticação no SMTP do Gmail (EAUTH). Use o e-mail completo em SMTP_USER e uma Senha de app de 16 dígitos em SMTP_PASS (verificação em duas etapas ativada no Google).'.slice(
      0,
      290
    );
  }

  if (
    lower.includes('wrong version number') ||
    lower.includes('tls') ||
    lower.includes('ssl')
  ) {
    return 'Erro de TLS/SSL na conexão SMTP do Gmail. Para SMTP_PORT=587 defina SMTP_SECURE="false"; para SMTP_PORT=465 defina SMTP_SECURE="true".'.slice(
      0,
      290
    );
  }

  if (
    code === 'ETIMEDOUT' ||
    code === 'ECONNECTION' ||
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND'
  ) {
    return `Não foi possível conectar ao servidor SMTP (${code}). Confira SMTP_HOST="smtp.gmail.com" e SMTP_PORT="587" ou "465".`.slice(
      0,
      290
    );
  }

  return 'Não foi possível concluir o envio do e-mail pelo servidor SMTP. Verifique a configuração com o administrador.';
}
