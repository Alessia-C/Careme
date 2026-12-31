export interface ServiceMessage {
  eyebrow: string;
  title: string;
  text: string;
  // Closing line, below the text.
  note?: string;
}

// Neutral on purpose: the page is shown for a server outage, an attack or a
// planned maintenance, so it must not claim any of them. The same words are in
// maintenance.html, which is served when the app cannot be loaded at all.
export const MAINTENANCE_MESSAGE: ServiceMessage = {
  eyebrow: 'Service notice',
  title: "We'll be back soon",
  text: 'The site is temporarily unavailable. Nothing is wrong with your account or your products, and there is nothing you need to do.',
  note: 'Thank you for your patience.',
};

// A crash of the app is not a maintenance: it must not say so.
export const GENERIC_ERROR_MESSAGE: ServiceMessage = {
  eyebrow: 'Unexpected error',
  title: 'Something went wrong',
  text: 'Reload the page to try again. If the problem continues, please come back later.',
};

export const NOT_FOUND_MESSAGE: ServiceMessage = {
  eyebrow: 'Error 404',
  title: 'Page not found',
  text: 'The page you are looking for does not exist.',
};
