import type { ChangeEvent, SubmitEvent } from 'react';

type FieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

// The handlers of useForm read only `target.value`, so that is all the fake
// event has. The cast is the one place where the test lies about the type.
export const changeEvent = <Element extends FieldElement = HTMLInputElement>(
  value: string,
) => ({ target: { value } }) as ChangeEvent<Element>;

// The handler of useSubmit only calls `preventDefault`. Same cast, same reason.
export const submitEvent = () =>
  ({ preventDefault: () => {} }) as SubmitEvent<HTMLFormElement>;
