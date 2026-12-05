import { useEffect, useRef } from 'react';

// The button that starts an edit is gone while the form is open, so when the
// form closes the focus would fall to the dialog. It goes to the button that
// took its place: attach the returned ref to it.
export function useFocusAfterEdit(isEditing: boolean) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(isEditing);

  useEffect(() => {
    if (wasEditing.current && !isEditing) {
      buttonRef.current?.focus();
    }
    wasEditing.current = isEditing;
  }, [isEditing]);

  return buttonRef;
}
