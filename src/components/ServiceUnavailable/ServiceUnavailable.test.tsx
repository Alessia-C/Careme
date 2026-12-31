import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ServiceUnavailable from './ServiceUnavailable';
import {
  GENERIC_ERROR_MESSAGE,
  MAINTENANCE_MESSAGE,
  NOT_FOUND_MESSAGE,
} from './messages';

describe('ServiceUnavailable', () => {
  it('shows the maintenance message by default', () => {
    render(<ServiceUnavailable />);

    expect(
      screen.getByRole('heading', { level: 1, name: "We'll be back soon" }),
    ).toBeInTheDocument();
    expect(screen.getByText('Service notice')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The site is temporarily unavailable. Nothing is wrong with your account or your products, and there is nothing you need to do.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Thank you for your patience.'),
    ).toBeInTheDocument();
  });

  it('is the only content of the page: a main landmark with a single h1', () => {
    render(<ServiceUnavailable />);

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getAllByRole('heading')).toHaveLength(1);
  });

  // The design has no action on purpose: the user reloads by hand.
  it('has no button and no link', () => {
    render(<ServiceUnavailable />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('hides the decorative icon from assistive technology', () => {
    render(<ServiceUnavailable />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('shows another message in the same page', () => {
    render(<ServiceUnavailable message={GENERIC_ERROR_MESSAGE} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Thank you for your patience.'),
    ).not.toBeInTheDocument();
  });
});

describe('messages', () => {
  it('only the maintenance message thanks the user for the patience', () => {
    expect(MAINTENANCE_MESSAGE.note).toBe('Thank you for your patience.');
    expect(GENERIC_ERROR_MESSAGE.note).toBeUndefined();
    expect(NOT_FOUND_MESSAGE.note).toBeUndefined();
  });
});
