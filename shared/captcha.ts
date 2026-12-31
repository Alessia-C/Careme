// Shared by api/ and src/: the page tells the two captcha failures apart from
// the other 400 and 503 answers of the auth endpoints by these messages.
export const CAPTCHA_FAILED_MESSAGE = 'Captcha verification failed';
export const CAPTCHA_UNAVAILABLE_MESSAGE =
  'Captcha verification is unavailable, please try again later';
