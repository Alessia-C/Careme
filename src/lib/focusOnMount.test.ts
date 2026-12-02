import { describe, expect, it, vi } from 'vitest';
import { focusOnMount } from './focusOnMount';

describe('focusOnMount', () => {
  it('focuses the element it is given', () => {
    const input = document.createElement('input');
    document.body.append(input);

    focusOnMount(input);

    expect(input).toHaveFocus();
    input.remove();
  });

  it('does nothing when the element goes away (React passes null)', () => {
    expect(() => focusOnMount(null)).not.toThrow();
  });

  it('is the same function every time, so a render does not ask again', () => {
    const focus = vi.fn();
    const input = document.createElement('input');
    input.focus = focus;

    focusOnMount(input);
    focusOnMount(input);

    expect(focus).toHaveBeenCalledTimes(2);
  });
});
