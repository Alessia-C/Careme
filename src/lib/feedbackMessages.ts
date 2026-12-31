import { PRODUCTS_MAX_PER_USER } from '@shared/products';

// The feedback of a form refused because of too many attempts (429): the same
// words wherever a form shows a title and a description.
export const RATE_LIMITED_FEEDBACK = {
  title: 'Too many attempts',
  description: 'Please wait a moment and try again.',
};

// The same feedback as one sentence, for the places that show a single text.
export const RATE_LIMITED_MESSAGE = `${RATE_LIMITED_FEEDBACK.title}. ${RATE_LIMITED_FEEDBACK.description}`;

// The title of a feedback for a failure on the server: shared by every form.
export const SERVER_ERROR_TITLE = 'Server Error';

// Said when the user has the maximum number of products: shown under the Add
// button, announced to assistive technology and in the drawer after a 409.
export const PRODUCTS_LIMIT_MESSAGE = `You have reached the limit of ${PRODUCTS_MAX_PER_USER} products. Delete one to add another.`;

// How long a feedback that closes by itself stays on screen: long enough to
// read it, short enough not to stay on the page. One value for every feedback.
export const FEEDBACK_AUTO_CLOSE_MS = 8000;

// Said by a submit button that cannot be pressed yet: it names the fix without
// a message on screen for every field.
export const SUBMIT_HINT_MESSAGE = 'Complete the form correctly to continue.';

// Said by a submit button of a form that is complete but still waits for the
// security check: the reason is not a field the user can fix.
export const CAPTCHA_PENDING_HINT = 'Waiting for the security check…';

// Shown when a form is sent while it is not valid: the same words in every form.
export const INVALID_FORM_FEEDBACK = {
  title: 'Validation Error',
  description: 'Please fix the errors',
};

// Said when a form is being sent: a user who tries to leave then hears why
// nothing happens.
export const SAVING_MESSAGE = 'Saving in progress';
