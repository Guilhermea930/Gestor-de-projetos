export interface InviteLinkContext {
  tenantId: string | null;
  email: string;
  tenantName: string;
  isEmailSignInLink: boolean;
}

function sanitizeInviteTenantId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned;
}

export function isPrivateDevOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('ais-dev-')
    );
  } catch {
    return false;
  }
}

export function resolvePublicInviteOrigin(
  currentOrigin: string,
  configuredPublicOrigin?: string
): string {
  const configured = (configuredPublicOrigin ?? '').trim().replace(/\/+$/, '');
  if (configured) {
    try {
      const parsedConfigured = new URL(configured);
      if (parsedConfigured.protocol === 'http:' || parsedConfigured.protocol === 'https:') {
        return parsedConfigured.origin;
      }
    } catch {
      // ignore invalid configured override
    }
  }

  const cleanOrigin = currentOrigin.trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(cleanOrigin);
    if (parsed.hostname.toLowerCase().startsWith('ais-dev-')) {
      parsed.hostname = `ais-pre-${parsed.hostname.slice('ais-dev-'.length)}`;
      return parsed.origin;
    }
    return parsed.origin;
  } catch {
    return cleanOrigin || 'https://mainproject.app';
  }
}

/**
 * Builds an invite URL for MainProject without using Firebase Identity Platform's
 * reserved `tenantId` query parameter (which triggers `auth/tenant-id-mismatch`),
 * and converts private `ais-dev-*` preview hosts to their public `ais-pre-*` origin
 * so external invitees do not hit the private AI Studio auth gate / 404.
 */
export function buildInviteAccessUrl(params: {
  origin: string;
  email: string;
  tenantId: string;
  tenantName?: string;
  configuredPublicOrigin?: string;
}): string {
  const cleanOrigin = resolvePublicInviteOrigin(
    params.origin,
    params.configuredPublicOrigin
  );
  const cleanTenantId = sanitizeInviteTenantId(params.tenantId);
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanTenantName = (params.tenantName ?? '').trim().slice(0, 80);

  const search = new URLSearchParams();
  if (cleanTenantId) {
    search.set('inviteTenant', cleanTenantId);
  }
  if (cleanEmail) {
    search.set('inviteEmail', cleanEmail);
  }
  if (cleanTenantName) {
    search.set('inviteTenantName', cleanTenantName);
  }

  const qs = search.toString();
  return qs ? `${cleanOrigin}/?${qs}` : `${cleanOrigin}/`;
}

/**
 * Strips any stray `tenantId` query parameter (both top-level and inside nested
 * `continueUrl`) from a Firebase Auth email-link URL so neither legacy links nor
 * proxied links trigger `auth/tenant-id-mismatch`.
 */
export function sanitizeFirebaseEmailLinkUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.searchParams.has('tenantId')) {
      const legacyTenant = parsed.searchParams.get('tenantId')?.trim() ?? '';
      if (legacyTenant && !parsed.searchParams.has('inviteTenant')) {
        parsed.searchParams.set('inviteTenant', sanitizeInviteTenantId(legacyTenant));
      }
      parsed.searchParams.delete('tenantId');
    }

    const nestedContinue = parsed.searchParams.get('continueUrl');
    if (nestedContinue) {
      try {
        const inner = new URL(nestedContinue);
        if (inner.searchParams.has('tenantId')) {
          const innerTenant = inner.searchParams.get('tenantId')?.trim() ?? '';
          if (innerTenant && !inner.searchParams.has('inviteTenant')) {
            inner.searchParams.set('inviteTenant', sanitizeInviteTenantId(innerTenant));
          }
          inner.searchParams.delete('tenantId');
          parsed.searchParams.set('continueUrl', inner.toString());
        }
      } catch {
        // ignore invalid nested continueUrl
      }
    }

    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function parseInviteContextFromUrl(rawUrl: string): InviteLinkContext | null {
  try {
    const parsed = new URL(rawUrl);
    const params = parsed.searchParams;

    let rawTenant =
      params.get('inviteTenant') ?? params.get('tenantId') ?? '';
    let rawEmail = params.get('inviteEmail') ?? '';
    let rawTenantName = params.get('inviteTenantName') ?? '';

    const nestedContinue = params.get('continueUrl');
    if (nestedContinue) {
      try {
        const inner = new URL(nestedContinue);
        rawTenant = rawTenant || inner.searchParams.get('inviteTenant') || inner.searchParams.get('tenantId') || '';
        rawEmail = rawEmail || inner.searchParams.get('inviteEmail') || '';
        rawTenantName = rawTenantName || inner.searchParams.get('inviteTenantName') || '';
      } catch {
        // ignore invalid nested continueUrl
      }
    }

    const tenantId = rawTenant ? sanitizeInviteTenantId(rawTenant) : null;
    const email = rawEmail.trim().toLowerCase();
    const tenantName = rawTenantName.trim().slice(0, 80);
    const isEmailSignInLink =
      params.get('mode') === 'signIn' && Boolean(params.get('oobCode'));

    if (!tenantId && !email && !tenantName && !isEmailSignInLink) {
      return null;
    }

    return {
      tenantId: tenantId || null,
      email,
      tenantName,
      isEmailSignInLink,
    };
  } catch {
    return null;
  }
}

export function stripInviteQueryParamsFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const keysToRemove = [
      'inviteTenant',
      'inviteEmail',
      'inviteTenantName',
      'tenantId',
      'apiKey',
      'oobCode',
      'mode',
      'lang',
      'continueUrl',
    ];
    for (const k of keysToRemove) {
      parsed.searchParams.delete(k);
    }
    const qs = parsed.searchParams.toString();
    return qs ? `${parsed.pathname}?${qs}${parsed.hash}` : `${parsed.pathname}${parsed.hash}`;
  } catch {
    return '/';
  }
}
