import type { Ref } from 'react';
import FormFields, {
  type FieldDescriptor,
} from '@/components/FormFields/FormFields';
import Input from '@/components/Input/Input';
import type { FieldBinding } from '@/hooks/useForm/useForm';
import type { UserEditFieldName, UserFieldName } from '@/lib/users/userForm';
import { ROLE_LABELS, STATUS_LABELS } from '@/lib/users/userLabels';
import type { User } from '@/lib/users/usersApi';
import { PROFILE_NAME_MAX_LENGTH } from '@shared/validation';

interface UserFieldsProps {
  // From `useForm().field`, with the rules of USER_FORM_RULES.
  field: (name: UserFieldName) => FieldBinding;
  // The dialog moves the focus to it when it opens: see Dialog.
  autoFocusFirstName?: boolean;
}

// One option per label, in the order of the labels.
const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));

// One descriptor per field, typed with its own name so the add form and the
// edit form (which has fewer fields) can both take them.
const getFirstNameField = (
  autoFocusFirstName?: boolean,
  firstNameRef?: Ref<HTMLInputElement>,
): FieldDescriptor<'firstName'> => ({
  kind: 'input',
  name: 'firstName',
  props: {
    ref: firstNameRef,
    'data-autofocus': autoFocusFirstName || undefined,
    label: 'First name*',
    placeholder: 'Enter first name',
    autoComplete: 'off',
    maxLength: PROFILE_NAME_MAX_LENGTH,
    required: true,
  },
});

const LAST_NAME_FIELD: FieldDescriptor<'lastName'> = {
  kind: 'input',
  name: 'lastName',
  props: {
    label: 'Last name*',
    placeholder: 'Enter last name',
    autoComplete: 'off',
    maxLength: PROFILE_NAME_MAX_LENGTH,
    required: true,
  },
};

const EMAIL_FIELD: FieldDescriptor<'email'> = {
  kind: 'input',
  name: 'email',
  props: {
    label: 'Email*',
    type: 'email',
    placeholder: 'john@example.com',
    autoComplete: 'off',
    required: true,
  },
};

const ROLE_FIELD: FieldDescriptor<'role'> = {
  kind: 'select',
  name: 'role',
  props: {
    label: 'Role*',
    required: true,
    children: toOptions(ROLE_LABELS),
  },
};

const STATUS_FIELD: FieldDescriptor<'status'> = {
  kind: 'select',
  name: 'status',
  props: {
    label: 'Status*',
    required: true,
    children: toOptions(STATUS_LABELS),
  },
};

// The fields of a user, as the admin sets them when creating an account.
const UserFields = ({ field, autoFocusFirstName }: UserFieldsProps) => (
  <FormFields
    fields={[
      getFirstNameField(autoFocusFirstName),
      LAST_NAME_FIELD,
      EMAIL_FIELD,
      ROLE_FIELD,
      STATUS_FIELD,
    ]}
    field={field}
  />
);

export default UserFields;

// A read only input is read as any other: this says it cannot be changed.
const READ_ONLY_HELPER = 'This can’t be changed.';

interface UserEditFieldsProps {
  // From `useForm().field`, with the rules of USER_EDIT_FORM_RULES.
  field: (name: UserEditFieldName) => FieldBinding;
  // Its email and role are shown, but the API does not let an admin change
  // them.
  user: User;
  // The drawer is already open when the edit starts, so the focus is asked
  // with a ref: see focusOnMount.
  firstNameRef?: Ref<HTMLInputElement>;
}

// The fields of a user the admin can change: the names and the status. The
// email and the role stay in their place, read only: not part of the form, so
// they cannot be sent.
export const UserEditFields = ({
  field,
  user,
  firstNameRef,
}: UserEditFieldsProps) => (
  <>
    <FormFields
      fields={[getFirstNameField(false, firstNameRef), LAST_NAME_FIELD]}
      field={field}
    />
    <Input
      label="Email"
      value={user.email}
      readOnly
      helperText={READ_ONLY_HELPER}
    />
    <Input
      label="Role"
      value={ROLE_LABELS[user.role]}
      readOnly
      helperText={READ_ONLY_HELPER}
    />
    <FormFields fields={[STATUS_FIELD]} field={field} />
  </>
);
