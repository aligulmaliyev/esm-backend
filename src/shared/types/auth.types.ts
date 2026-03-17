import { Role, AppModule } from './enums';

export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
  sessionId?: string;
}

export interface UserResponse {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: Role;
  isActive: boolean;
  isIndependent?: boolean;
  organizationId?: string;
  avatarUrl?: string | null;
  enabledModules?: AppModule[];
  bio?: string;
  subjects?: string[];
  experienceYears?: number;
  mustChangePassword: boolean;
  createdAt: Date;
}

export interface OrganizationResponse {
  id: string;
  name: string;
  logoUrl?: string | null;
  enabledModules: AppModule[];
  teacherRestrictions: TeacherModuleRestriction[];
}

export interface TeacherModuleRestriction {
  teacherId: string;
  teacherName: string;
  restrictedModules: AppModule[];
}

export interface AuthResponse {
  user: UserResponse;
  organization?: OrganizationResponse;
  accessToken: string;
  refreshToken: string;
}
