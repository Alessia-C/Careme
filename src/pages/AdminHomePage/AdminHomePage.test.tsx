import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AdminHomePage from './AdminHomePage';

describe('AdminHomePage', () => {
  it('shows the Users heading as the page title', () => {
    render(<AdminHomePage />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Users' }),
    ).toBeInTheDocument();
  });

  it('sets the document title', () => {
    render(<AdminHomePage />);

    expect(document.title).toBe('Users – Careme');
  });
});
