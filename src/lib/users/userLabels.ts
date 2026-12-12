import type { Role, UserStatus } from '@shared/validation';

// How the admin screens call each role and status. The order is the one of
// the select options.
export const ROLE_LABELS: Record<Role, string> = {
  user: 'User',
  admin: 'Admin',
};

export const STATUS_LABELS: Record<UserStatus, string> = {
  active: 'Active',
  blocked: 'Blocked',
};
