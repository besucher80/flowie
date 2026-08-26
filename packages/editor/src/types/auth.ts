export type UserRole = 'admin' | 'editor' | 'viewer';

export interface IAuthUser {
  id: string;
  keycloakSub: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface IAuthConfig {
  enabled: boolean;
  keycloakUrl: string;
  realm: string;
  clientId: string;
}
