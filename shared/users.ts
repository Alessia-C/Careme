// Page size of the admin user list. The maximum is repeated in the list_users
// database function: change it there with a new migration.
export const USERS_DEFAULT_LIMIT = 10;
export const USERS_MAX_LIMIT = 20;

// The 403 of PUT /api/users/:id when an admin blocks their own account. The
// frontend tells it from the other 403s (which end the session) by this text.
export const OWN_ACCOUNT_BLOCK_MESSAGE = 'You cannot block your own account';
