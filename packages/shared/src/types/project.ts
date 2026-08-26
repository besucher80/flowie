export type ProjectRole = 'owner' | 'editor' | 'viewer';

export interface IProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface IProjectMember {
  projectId: string;
  userId: string;
  role: ProjectRole;
  displayName?: string;
  email?: string;
}

export interface IProjectWithRole extends IProject {
  role: ProjectRole;
}
