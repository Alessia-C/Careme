import type { ReactNode, Ref, SubmitEvent } from 'react';
import DrawerForm from '@/components/DrawerForm/DrawerForm';
import type { FieldBinding } from '@/hooks/useForm/useForm';
import type { UserEditFieldName } from '@/lib/users/userForm';
import type { User } from '@/lib/users/usersApi';
import { UserEditFields } from '../../../UserFields/UserFields';

interface UserEditFormProps {
  field: (name: UserEditFieldName) => FieldBinding;
  user: User;
  firstNameRef?: Ref<HTMLInputElement>;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  // Only for what the admin must fix: while sending the button stays focusable.
  isSubmitDisabled: boolean;
  isSubmitting: boolean;
  feedback?: ReactNode;
}

// The fields of a user with the buttons that save or leave them. The form
// state stays in the drawer, which also needs to know when it has changes.
const UserEditForm = ({
  field,
  user,
  firstNameRef,
  onSubmit,
  onCancel,
  isSubmitDisabled,
  isSubmitting,
  feedback,
}: UserEditFormProps) => (
  <DrawerForm
    data-testid="user-edit-form"
    onSubmit={onSubmit}
    onCancel={onCancel}
    submitLabel={isSubmitting ? 'Updating…' : 'Update'}
    isSubmitDisabled={isSubmitDisabled}
    isSubmitting={isSubmitting}
    isCancelDisabled={isSubmitting}
    feedback={feedback}
  >
    <UserEditFields field={field} user={user} firstNameRef={firstNameRef} />
  </DrawerForm>
);

export default UserEditForm;
