interface JwkKey {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
  use?: string;
}

interface CertResponse {
  keys: JwkKey[];
}

interface AccessJwtPayload {
  aud?: string[];
  iss?: string;
  exp?: number;
  email?: string;
}

const jwksCache = new Map<string, { fetchedAt: number; keys: JwkKey[] }>();
const JWKS_TTL_MS = 60 * 60 * 1000;

function decodeBase64Url(input: string): Uint8Array {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  const b64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function parseJwt(token: string): { header: Record<string, unknown>; payload: AccessJwtPayload; signature: Uint8Array; signed: string } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0]!))) as Record<string, unknown>;
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1]!))) as AccessJwtPayload;
    const signature = decodeBase64Url(parts[2]!);
    return { header, payload, signature, signed: `${parts[0]}.${parts[1]}` };
  } catch {
    return null;
  }
}

async function getJwks(teamDomain: string): Promise<JwkKey[]> {
  const cached = jwksCache.get(teamDomain);
  if (cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS) {
    return cached.keys;
  }
  const url = `https://${teamDomain}/cdn-cgi/access/certs`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`jwks_fetch_${res.status}`);
  const body = (await res.json()) as CertResponse;
  jwksCache.set(teamDomain, { fetchedAt: Date.now(), keys: body.keys ?? [] });
  return body.keys ?? [];
}

async function verifyRs256(signed: string, signature: Uint8Array, jwk: JwkKey): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const data = new TextEncoder().encode(signed);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, data);
}

export type AccessAuthResult =
  | { ok: true; email?: string }
  | { ok: false; status: number; error: string };

export async function verifyAccessJwt(env: Env, request: Request): Promise<AccessAuthResult> {
  if (env.ADMIN_DEV_BYPASS === 'true') {
    return { ok: true, email: 'dev-bypass@local' };
  }

  const team = env.CF_ACCESS_TEAM_DOMAIN?.trim();
  const aud = env.CF_ACCESS_AUD?.trim();
  if (!team || !aud) {
    return { ok: false, status: 500, error: 'access_not_configured' };
  }

  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) {
    return { ok: false, status: 401, error: 'missing_jwt' };
  }

  const parsed = parseJwt(token);
  if (!parsed) {
    return { ok: false, status: 401, error: 'invalid_jwt' };
  }

  const alg = parsed.header.alg;
  if (alg !== 'RS256') {
    return { ok: false, status: 401, error: 'invalid_alg' };
  }

  const now = Math.floor(Date.now() / 1000);
  if (!parsed.payload.exp || parsed.payload.exp < now) {
    return { ok: false, status: 401, error: 'jwt_expired' };
  }

  const iss = parsed.payload.iss;
  const expectedIss = `https://${team}`;
  if (iss !== expectedIss) {
    return { ok: false, status: 401, error: 'invalid_iss' };
  }

  const audClaim = parsed.payload.aud;
  const audList = Array.isArray(audClaim) ? audClaim : audClaim ? [audClaim] : [];
  if (!audList.includes(aud)) {
    return { ok: false, status: 401, error: 'invalid_aud' };
  }

  const kid = parsed.header.kid as string | undefined;
  let keys: JwkKey[];
  try {
    keys = await getJwks(team);
  } catch {
    return { ok: false, status: 502, error: 'jwks_unavailable' };
  }

  const candidate = kid ? keys.filter((k) => k.kid === kid) : keys;
  let verified = false;
  for (const jwk of candidate) {
    if (await verifyRs256(parsed.signed, parsed.signature, jwk)) {
      verified = true;
      break;
    }
  }
  if (!verified) {
    return { ok: false, status: 401, error: 'invalid_signature' };
  }

  return { ok: true, email: parsed.payload.email };
}