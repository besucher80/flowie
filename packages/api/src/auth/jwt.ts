import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { authConfig, getJwksUrl, getKeycloakIssuer } from './config.js';

const jwks = createRemoteJWKSet(new URL(getJwksUrl()));

export async function verifyAccessToken(token: string): Promise<JWTPayload> {
  const { payload } = await jwtVerify(token, jwks, {
    issuer: getKeycloakIssuer(),
  });
  return payload;
}

export function extractBearerToken(authorization?: string): string | null {
  if (!authorization?.startsWith('Bearer ')) return null;
  const token = authorization.slice('Bearer '.length).trim();
  return token || null;
}

export function getTokenRoles(payload: JWTPayload): string[] {
  const realmAccess = payload.realm_access as { roles?: string[] } | undefined;
  const realmRoles = realmAccess?.roles ?? [];
  const resourceAccess = payload.resource_access as Record<string, { roles?: string[] }> | undefined;
  const clientRoles = resourceAccess?.[authConfig.clientId]?.roles ?? [];
  return [...new Set([...realmRoles, ...clientRoles])];
}
