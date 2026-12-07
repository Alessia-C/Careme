import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  changePassword,
  type ChangePasswordResult,
} from '@/lib/account/accountApi';
import {
  PASSWORD_FORM_RULES,
  toPasswordInput,
} from '@/lib/account/profileForm';
import { SAME_PASSWORD_MESSAGE, validatePassword } from '@shared/validation';
import { broadcastRefresh } from '@/lib/auth/sessionChannel';
import useAuthStore from '@/stores/authStore';
import { useForm } from '@/hooks/useForm/useForm';
import { useTimedFlag } from '@/hooks/useTimedFlag/useTimedFlag';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';

// The password change: the form, the save and what follows it. Apart from the
// drawer for the same reason as useProfileEditor.
export function usePasswordEditor() {
  const queryClient = useQueryClient();
  const setExpiresAt = useAuthStore((state) => state.setExpiresAt);
  const setRefreshPaused = useAuthStore((state) => state.setRefreshPaused);
  const [isEditing, setIsEditing] = useState(false);
  // The confirmation goes away by itself.
  const [isChanged, setIsChanged] = useTimedFlag();

  const { values, isValid, isDirty, reset, field } =
    useForm(PASSWORD_FORM_RULES);
  const {
    isSubmitting,
    errorReason,
    isInvalidAttempt,
    handleSubmit,
    reset: resetSubmit,
  } = useSubmit({
    isValid,
    action: async (): Promise<ChangePasswordResult> => {
      // The change replaces the cookies of the session: a request still on its
      // way with the old ones would be answered with a 401, which ends the
      // session. Cancelling them first avoids it.
      // Remembered before the cancel: they are the only ones to ask again.
      const cancelled = new Set(
        queryClient
          .getQueryCache()
          .findAll({ fetchStatus: 'fetching' })
          .map((query) => query.queryHash),
      );
      await queryClient.cancelQueries();
      // The same goes for a renewal of the session: it waits until the cookies
      // are the new ones.
      setRefreshPaused(true);
      try {
        const result = await changePassword(toPasswordInput(values));
        if (result.ok) {
          // The session moved to the new cookies: its timer and the other tabs
          // need the new expiry, as after a renewal. Set before the pause ends,
          // so the timer never restarts from the old one.
          setExpiresAt(result.expiresAt);
          broadcastRefresh(result.expiresAt);
        }
        return result;
      } finally {
        setRefreshPaused(false);
        // Whatever the answer, the queries cancelled above must not stay
        // loading: they are asked again, with the cookies the browser has now.
        // Only those: the lists already loaded have not changed.
        void queryClient.invalidateQueries({
          predicate: (query) => cancelled.has(query.queryHash),
        });
      }
    },
    onSuccess: () => {
      // Back to empty: the passwords must not stay in the page.
      reset();
      setIsChanged(true);
      setIsEditing(false);
    },
  });

  // Shown on the new password field, once the user has left it. A password that
  // also breaks the policy gets the checklist instead: that is what to fix first.
  const newPasswordError =
    field('newPassword').hasError &&
    validatePassword(values.newPassword) &&
    values.newPassword === values.currentPassword
      ? SAME_PASSWORD_MESSAGE
      : undefined;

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
    isInvalidAttempt,
    newPasswordError,
    field,
    handleSubmit,
    start,
    // Also empties the passwords: closing the form must not leave them in the
    // page.
    cancel: () => {
      reset();
      setIsEditing(false);
    },
  };
}

export type PasswordEditor = ReturnType<typeof usePasswordEditor>;
