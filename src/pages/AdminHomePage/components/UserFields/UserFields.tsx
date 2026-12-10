import FormFields, {
  type FieldDescriptor,
} from '@/components/FormFields/FormFields';
import type { FieldBinding } from '@/hooks/useForm/useForm';
import type { UserFieldName } from '@/lib/users/userForm';
import { PROFILE_NAME_MAX_LENGTH } from '@shared/validation';

interface UserFieldsProps {
  // From `useForm().field`, with the rules of USER_FORM_RULES.
  field: (name: UserFieldName) => FieldBinding;
  // The dialog moves the focus to it when it opens: see Dialog.
  autoFocusFirstName?: boolean;
}

// The fields of a user, as the admin sets them when creating an account.
const UserFields = ({ field, autoFocusFirstName }: UserFieldsProps) => {
  const fields: FieldDescriptor<UserFieldName>[] = [
    {
      kind: 'input',
      name: 'firstName',
      props: {
        'data-autofocus': autoFocusFirstName || undefined,
        label: 'First name*',
        placeholder: 'Enter first name',
        autoComplete: 'off',
        maxLength: PROFILE_NAME_MAX_LENGTH,
        required: true,
      },
    },
    {
      kind: 'input',
      name: 'lastName',
      props: {
        label: 'Last name*',
        placeholder: 'Enter last name',
        autoComplete: 'off',
        maxLength: PROFILE_NAME_MAX_LENGTH,
        required: true,
      },
    },
    {
      kind: 'input',
      name: 'email',
      props: {
        label: 'Email*',
        type: 'email',
        placeholder: 'john@example.com',
        autoComplete: 'off',
        required: true,
      },
    },
    {
      kind: 'select',
      name: 'role',
      props: {
        label: 'Role*',
        required: true,
        children: [
          <option key="user" value="user">
            User
          </option>,
          <option key="admin" value="admin">
            Admin
          </option>,
        ],
      },
    },
    {
      kind: 'select',
      name: 'status',
      props: {
        label: 'Status*',
        required: true,
        children: [
          <option key="active" value="active">
            Active
          </option>,
          <option key="blocked" value="blocked">
            Blocked
          </option>,
        ],
      },
    },
  ];

  return <FormFields fields={fields} field={field} />;
};

export default UserFields;
