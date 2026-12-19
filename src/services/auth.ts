import type { User, UserRole } from '../types/models';
export interface SessionService {
  byRole(users: User[], role: UserRole): User;
  byEmail(users: User[], email: string): User | null;
}
export const demoAuth: SessionService = {
  byRole: (users, role) => users.find((u) => u.role === role)!,
  byEmail: (users, email) => users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()) ?? null,
};
