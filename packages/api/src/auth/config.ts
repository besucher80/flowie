import type { IAuthConfig } from '@n8n-rebuild/shared';

export const authConfig: IAuthConfig = {
  enabled: process.env.AUTH_ENABLED === 'true',
  keycloakUrl: process.env.KEYCLOAK_URL ?? 'http://localhost:8080',
  realm: process.env.KEYCLOAK_REALM ?? 'n8n-rebuild',
  clientId: process.env.KEYCLOAK_EDITOR_CLIENT_ID ?? 'n8n-rebuild-editor',
};

export function getKeycloakIssuer(): string {
  return `${authConfig.keycloakUrl.replace(/\/$/, '')}/realms/${authConfig.realm}`;
}

export function getJwksUrl(): string {
  return `${getKeycloakIssuer()}/protocol/openid-connect/certs`;
}
