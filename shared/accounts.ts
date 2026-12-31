// Emergency cap on the number of accounts (#304), not a user limit: it must
// stay far above the real number of users, so a signup flood cannot fill the
// free database quota. The BEFORE INSERT trigger on profiles enforces it
// (shared/accounts.test.ts checks the migration uses the same number and error
// code). Raising it takes a new migration; lowering it is not safe.
export const MAX_ACCOUNTS = 1000;
export const ACCOUNT_LIMIT_ERROR_CODE = 'LP002';
