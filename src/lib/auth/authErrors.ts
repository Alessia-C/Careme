import { RATE_LIMITED_MESSAGE } from '@/lib/feedbackMessages';

// Messages for the failure reasons every auth endpoint can return.
// Forms spread this and add the reasons specific to their endpoint.
export const COMMON_AUTH_ERROR_DESCRIPTIONS = {
  failed: 'We couldn’t complete your request. Please try again.',
  'rate-limited': RATE_LIMITED_MESSAGE,
};
