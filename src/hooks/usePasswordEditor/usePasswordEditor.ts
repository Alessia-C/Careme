import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  changePassword,
  type ChangePasswordResult,
} from '../../lib/accountApi';
import { PASSWORD_FORM_RULES, toPasswordInput } from '../../lib/profileForm';
import { broadcastRefresh } from '../../lib/sessionChannel';
import useAuthStore from '../../stores/authStore';
import { useForm } from '../useForm/useForm';
import { useTimedFlag } from '../useTimedFlag/useTimedFlag';
import { useSubmit } from '../useSubmit/useSubmit';

// The password change: the form, the save and what follows it. Apart from the
// drawer for the same reason as useProfileEditor.
export function usePasswordEditor() {
  const queryClient = useQueryClient();
  const setExpiresAt = useAuthStore((state) => state.setExpiresAt);
  const [isEditing, setIsEditing] = useState(false);
  // The confirmation goes away by itself.
  const [isChanged, setIsChanged] = useTimedFlag();

  const { values, isValid, isDirty, reset, field } =
    useForm(PASSWORD_FORM_RULES);
  const {
    isSubmitting,
    errorReason,
    handleSubmit,
    reset: resetSubmit,
  } = useSubmit({
    isValid,
    action: async (): Promise<ChangePasswordResult> => {
      // The change replaces the cookies of the session: a request still on its
      // way with the old ones would be answered with a 401, which ends the
      // session. Cancelling them first avoids it.
      await queryClient.cancelQueries();
      return changePassword(toPasswordInput(values));
    },
    onSuccess: ({ expiresAt }) => {
      // The session moved to the new cookies: its timer and the other tabs
      // need the new expiry, as after a renewal.
      setExpiresAt(expiresAt);
      broadcastRefresh(expiresAt);
      // Back to empty: the passwords must not stay in the page.
      reset();
      setIsChanged(true);
      setIsEditing(false);
    },
  });

  const start = () => {
    reset();
    resetSubmit();
    setIsChanged(false);
    setIsEditing(true);
  };

  return {
    isEditing,
    isDirty,
    isValid,
    isChanged,
    isSubmitting,
    errorReason,
    field,
    handleSubmit,
    start,
    cancel: () => setIsEditing(false),
  };
}

export type PasswordEditor = ReturnType<typeof usePasswordEditor>;
