import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  cacheUpdatedAccount,
  updateAccount,
  type Account,
  type UpdateAccountResult,
} from '@/lib/account/accountApi';
import {
  accountToFormValues,
  PROFILE_FORM_RULES,
  toAccountInput,
} from '@/lib/account/profileForm';
import useAuthStore from '@/stores/authStore';
import { useForm } from '@/hooks/useForm/useForm';
import { useTimedFlag } from '@/hooks/useTimedFlag/useTimedFlag';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';

// The edit of the first and last name: the form, the save and what follows it.
// It lives apart from the drawer because the drawer also has to know whether
// there are changes (to ask before leaving) and whether the other forms may
// start.
export function useProfileEditor(account: Account | undefined) {
  const queryClient = useQueryClient();
  const updateUserNames = useAuthStore((state) => state.updateUserNames);
  const [isOpen, setIsOpen] = useState(false);
  // The confirmation goes away by itself.
  const [isUpdated, setIsUpdated] = useTimedFlag();
  // Without the account there is nothing to edit, even if the form is open.
  const isEditing = isOpen && account !== undefined;

  const { values, isValid, isDirty, reset, field } =
    useForm(PROFILE_FORM_RULES);
  const {
    isSubmitting,
    errorReason,
    isInvalidAttempt,
    handleSubmit,
    reset: resetSubmit,
  } = useSubmit({
    isValid,
    action: (): Promise<UpdateAccountResult> =>
      updateAccount(toAccountInput(values)),
    onSuccess: ({ account: updated }) => {
      cacheUpdatedAccount(queryClient, updated);
      // The header and the badge read the names from the session.
      updateUserNames(updated.firstName, updated.lastName);
      setIsUpdated(true);
      setIsOpen(false);
    },
  });

  const start = () => {
    if (!account) return;
    reset(accountToFormValues(account));
    resetSubmit();
    setIsUpdated(false);
    setIsOpen(true);
  };

  const hasValidationError =
    field('firstName').hasError || field('lastName').hasError;

  return {
    isEditing,
    isDirty,
    isValid,
    isUpdated,
    isSubmitting,
    errorReason,
    isInvalidAttempt,
    hasValidationError,
    field,
    handleSubmit,
    start,
    cancel: () => setIsOpen(false),
  };
}

export type ProfileEditor = ReturnType<typeof useProfileEditor>;
