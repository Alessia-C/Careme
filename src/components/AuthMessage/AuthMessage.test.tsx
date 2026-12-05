import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AuthMessage from './AuthMessage';

describe('AuthMessage', () => {
  it('shows the heading and description and moves focus to the heading', () => {
    render(
      <AuthMessage
        title="Done – Careme"
        heading="All set"
        description="Check your inbox."
      />,
    );

    expect(screen.getByRole('heading', { name: 'All set' })).toHaveFocus();
    expect(screen.getByText('Check your inbox.')).toBeInTheDocument();
    expect(document.title).toBe('Done – Careme');
  });
});
