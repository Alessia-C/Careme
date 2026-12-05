// The feedback of a form refused because of too many attempts (429): the same
// words wherever a form shows a title and a description.
export const RATE_LIMITED_FEEDBACK = {
  title: 'Too many attempts',
  description: 'Please wait a moment and try again.',
};

// How long a feedback that closes by itself stays on screen: long enough to
// read it, short enough not to stay on the page. One value for every feedback.
export const FEEDBACK_AUTO_CLOSE_MS = 8000;
