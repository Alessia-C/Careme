import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import VisuallyHidden from './VisuallyHidden';

describe('VisuallyHidden', () => {
  it('renders its text in the page, for assistive technology', () => {
    render(<VisuallyHidden>Only for screen readers</VisuallyHidden>);
    expect(screen.getByText('Only for screen readers')).toBeInTheDocument();
  });

  it('is a span by default', () => {
    render(<VisuallyHidden>Hint</VisuallyHidden>);
    expect(screen.getByText('Hint').tagName).toBe('SPAN');
  });

  it('can be a heading, with its id', () => {
    render(
      <VisuallyHidden as="h3" id="title">
        Danger zone
      </VisuallyHidden>,
    );
    const heading = screen.getByRole('heading', {
      level: 3,
      name: 'Danger zone',
    });
    expect(heading).toHaveAttribute('id', 'title');
  });

  it('can be the h1 of the page', () => {
    render(<VisuallyHidden as="h1">Your products</VisuallyHidden>);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Your products' }),
    ).toBeInTheDocument();
  });

  it('can be a polite live region that is not a status', () => {
    render(
      <VisuallyHidden as="p" ariaLive="polite">
        Saving in progress
      </VisuallyHidden>,
    );
    expect(screen.getByText('Saving in progress')).toHaveAttribute(
      'aria-live',
      'polite',
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('can be a status region', () => {
    render(
      <VisuallyHidden as="p" role="status">
        Saved
      </VisuallyHidden>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });
});
