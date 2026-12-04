import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useFocusAfterEdit } from './useFocusAfterEdit';

function Fixture({ isEditing }: { isEditing: boolean }) {
  const ref = useFocusAfterEdit(isEditing);
  return <button ref={ref}>Update</button>;
}

describe('useFocusAfterEdit', () => {
  it('does not take the focus when nothing was being edited', () => {
    render(<Fixture isEditing={false} />);
    expect(screen.getByRole('button')).not.toHaveFocus();
  });

  it('does not take the focus when the edit starts', () => {
    const { rerender } = render(<Fixture isEditing={false} />);
    rerender(<Fixture isEditing />);
    expect(screen.getByRole('button')).not.toHaveFocus();
  });

  it('gives the focus to the button when the edit ends', () => {
    const { rerender } = render(<Fixture isEditing />);
    rerender(<Fixture isEditing={false} />);
    expect(screen.getByRole('button')).toHaveFocus();
  });
});
