import type { FeedbackStatus } from '../../components/Feedback/Feedback';
import type { SignOutNotice } from '../../lib/signedOut';

export type LoginNotice = SignOutNotice | 'restore-failed' | 'password-reset';

export interface NoticeContent {
  status: FeedbackStatus;
  title: string;
  description?: string;
}

export const NOTICE_ID = 'login-notice';

// The other notices are warnings the user must be able to read: they stay until
// closed.
export const AUTO_CLOSING_NOTICES: ReadonlySet<LoginNotice> = new Set([
  'signed-out',
  'expired',
  'account-deleted',
]);

// Built once, outside the component: the copy and tone of each notice.
export const NOTICE_CONTENT: Record<LoginNotice, NoticeContent> = {
  'signed-out': {
    status: 'info',
    title: 'You have been signed out',
  },
  expired: {
    status: 'info',
    title: 'Your session expired due to inactivity',
  },
  'account-deleted': {
    status: 'success',
    title: 'Your account has been deleted',
  },
  'restore-failed': {
    status: 'error',
    title: "We couldn't restore your session",
    description: 'Check your connection and sign in again.',
  },
  'password-reset': {
    status: 'success',
    title: 'Your password has been reset',
    description: 'Log in with your new password.',
  },
  unconfirmed: {
    status: 'error',
    title: "We couldn't confirm the sign out",
    description:
      'Your session may still be active on this device. Close this browser window, or sign in and sign out again.',
  },
};
