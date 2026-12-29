import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useForm } from '../../hooks/useForm/useForm';
import {
  PASSWORD_POLICY_MESSAGE,
  validatePassword,
} from '../../../shared/validation';
import PasswordFields from './PasswordFields';

type Copy = Pick<
  Parameters<typeof PasswordFields>[0],
  | 'passwordLabel'
  | 'passwordPlaceholder'
  | 'confirmPlaceholder'
  | 'passwordError'
>;

// The fields as a form binds them, with the same rules.
const Harness = (copy: Copy) => {
  const { field } = useForm({
    password: { validate: validatePassword },
    confirmPassword: {
      validate: (confirm, current) => confirm === current.password,
    },
  });
  return (
    <PasswordFields
      password={field('password')}
      confirmPassword={field('confirmPassword')}
      {...copy}
    />
  );
};

const passwordInput = () => screen.getByLabelText('Password*');
const confirmInput = () => screen.getByLabelText('Confirm Password*');

describe('PasswordFields', () => {
  it('uses the signup copy by default', () => {
    render(<Harness />);

    expect(passwordInput()).toHaveAttribute('placeholder', 'Create a password');
    expect(confirmInput()).toHaveAttribute(
      'placeholder',
      'Confirm your password',
    );
  });

  it('accepts another label and placeholders', () => {
    render(
      <Harness
        passwordLabel="New Password*"
        passwordPlaceholder="Type it"
        confirmPlaceholder="Type it again"
      />,
    );

    expect(screen.getByLabelText('New Password*')).toHaveAttribute(
      'placeholder',
      'Type it',
    );
    expect(confirmInput()).toHaveAttribute('placeholder', 'Type it again');
  });

  it('explains an invalid password after blur, not while typing', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.type(passwordInput(), 'weak');
    expect(screen.queryByText(PASSWORD_POLICY_MESSAGE)).toBeNull();

    await user.tab();
    expect(passwordInput()).toHaveAccessibleDescription(
      PASSWORD_POLICY_MESSAGE,
    );
  });

  it('shows the error it is given instead of the policy one, after blur', async () => {
    const user = userEvent.setup();
    render(<Harness passwordError="Not allowed here" />);

    await user.type(passwordInput(), 'weak');
    await user.tab();

    expect(passwordInput()).toHaveAccessibleDescription('Not allowed here');
    expect(passwordInput()).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps the policy message when it is given no error of its own', async () => {
    const user = userEvent.setup();
    render(<Harness passwordError={undefined} />);

    await user.type(passwordInput(), 'weak');
    await user.tab();

    expect(passwordInput()).toHaveAccessibleDescription(
      PASSWORD_POLICY_MESSAGE,
    );
  });

  it('explains a missing password after blur', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(passwordInput());
    await user.tab();

    expect(passwordInput()).toHaveAccessibleDescription(
      PASSWORD_POLICY_MESSAGE,
    );
  });

  it('explains a mismatched confirmation after blur', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.type(passwordInput(), 'Valid123!');
    await user.type(confirmInput(), 'different');
    await user.tab();

    expect(confirmInput()).toHaveAccessibleDescription(
      'Passwords do not match',
    );
  });

  it('shows no message when both values are accepted', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.type(passwordInput(), 'Valid123!');
    await user.type(confirmInput(), 'Valid123!');
    await user.tab();

    expect(passwordInput()).not.toHaveAccessibleDescription();
    expect(confirmInput()).not.toHaveAccessibleDescription();
  });

  it('keeps room under the confirmation so the layout does not move on blur', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const helperOf = () =>
      document.getElementById(`${confirmInput().id}-helper`);
    expect(helperOf()).toHaveAttribute('data-reserved');

    await user.click(confirmInput());
    expect(helperOf()).toHaveTextContent('Passwords match');
    await user.tab();
    expect(helperOf()).toBeEmptyDOMElement();
  });
});
