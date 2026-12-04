// Fills the focus on a field as soon as it is on screen, so the user who pressed
// Update (or Change Password) can start typing. Used as a ref callback. Outside
// the component: a new function on every render would ask for the focus again
// each time.
export const focusOnMount = (element: HTMLInputElement | null) => {
  element?.focus();
};
