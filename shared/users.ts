// Page size of the admin user list. The maximum is repeated in the list_users
// database function: change it there with a new migration.
export const USERS_DEFAULT_LIMIT = 10;
export const USERS_MAX_LIMIT = 20;

// The 403 of PUT /api/users/:id when an admin blocks their own account. The
// frontend tells it from the other 403s (which end the session) by this text.
export const OWN_ACCOUNT_BLOCK_MESSAGE = 'You cannot block your own account';

// The 403s of DELETE /api/users/:id about the target, not the session. Like
// the one above, the frontend tells them from the other 403s by this text.
export const ADMIN_DELETE_MESSAGE = 'Admin accounts cannot be deleted';
export const OWN_ACCOUNT_DELETE_MESSAGE = 'You cannot delete your own account';
