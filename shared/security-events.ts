// The events recorded in security_events. The list is closed on purpose: the
// table has a check constraint with the same values, so an event that is not
// listed here cannot be written.
export const SECURITY_EVENT_TYPES = [
  'login_failed',
  'password_reset_requested',
  'password_reset_completed',
  'password_changed',
  'account_deleted_by_user',
] as const;

export type SecurityEventType = (typeof SECURITY_EVENT_TYPES)[number];

// account_deleted_by_user is written by delete_own_account() in the same
// transaction as the deletion, so the API never writes it.
export type ApiSecurityEventType = Exclude<
  SecurityEventType,
  'account_deleted_by_user'
>;
