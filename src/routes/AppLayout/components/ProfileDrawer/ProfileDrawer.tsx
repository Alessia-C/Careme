import { useState } from 'react';
import ContentState from '../../../../components/ContentState/ContentState';
import Drawer from '../../../../components/Drawer/Drawer';
import UnsavedChangesModal from '../../../../components/UnsavedChangesModal/UnsavedChangesModal';
import VisuallyHiddenStatus from '../../../../components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import { useAccount } from '../../../../hooks/useAccount/useAccount';
import { usePasswordEditor } from '../../../../hooks/usePasswordEditor/usePasswordEditor';
import { useProfileEditor } from '../../../../hooks/useProfileEditor/useProfileEditor';
import { useUnsavedChangesGuard } from '../../../../hooks/useUnsavedChangesGuard/useUnsavedChangesGuard';
import {
  PASSWORD_CHANGED_MESSAGE,
  PROFILE_UPDATED_MESSAGE,
} from '../../../../lib/profileForm';
import { WRONG_PASSWORD_MESSAGE } from '../../../../lib/accountApi';
import useAuthStore from '../../../../stores/authStore';
import DangerZoneSection from './components/DangerZoneSection/DangerZoneSection';
import DeleteAccountModal from './components/DeleteAccountModal/DeleteAccountModal';
import PersonalInfoSection from './components/PersonalInfoSection/PersonalInfoSection';
import SecuritySection from './components/SecuritySection/SecuritySection';
import styles from './ProfileDrawer.module.css';

// What asked to leave a form with changes, so Discard knows where to go.
type LeaveRequest = 'close' | 'cancel-profile' | 'cancel-password';

interface ProfileDrawerProps {
  open: boolean;
  onClose: () => void;
}

// The profile of the user in a drawer: the names, the password and the danger
// zone. Only one of the two forms can be open at a time, and the account
// cannot be deleted while one is. The header gives it a new key on every open,
// so it always starts in view mode.
const ProfileDrawer = ({ open, onClose }: ProfileDrawerProps) => {
  const { account, isPending, isError } = useAccount(open);
  const isAdmin = useAuthStore((state) => state.role === 'admin');
  const profile = useProfileEditor(account);
  const password = usePasswordEditor();
  const [leaveRequest, setLeaveRequest] = useState<LeaveRequest | null>(null);
  const [isConfirmingDeletion, setIsConfirmingDeletion] = useState(false);

  const hasChanges =
    (profile.isEditing && profile.isDirty) ||
    (password.isEditing && password.isDirty);
  const isSubmitting = profile.isSubmitting || password.isSubmitting;
  // The drawer is in every page, closed: it must not hold the user back then.
  const guard = useUnsavedChangesGuard(open && hasChanges);

  // The drawer stays in the page when it is closed: ending the forms first
  // empties the passwords that were typed, so they do not wait there for the
  // next opening.
  const closeDrawer = () => {
    profile.cancel();
    password.cancel();
    onClose();
  };

  // While it is being saved the answer is on its way, so leaving waits.
  const requestLeave = (request: LeaveRequest, isDirty: boolean) => {
    if (isSubmitting) return;
    if (isDirty) {
      setLeaveRequest(request);
    } else if (request === 'cancel-profile') {
      profile.cancel();
    } else if (request === 'cancel-password') {
      password.cancel();
    } else {
      closeDrawer();
    }
  };

  const keepEditing = () => {
    if (guard.isBlocked) guard.stay();
    setLeaveRequest(null);
  };

  const discardChanges = () => {
    const request = leaveRequest;
    setLeaveRequest(null);
    if (guard.isBlocked) {
      // The user leaves the page: the header, and so this drawer, stays on the
      // next one, so it must not keep the forms open with what was typed.
      closeDrawer();
      guard.proceed();
      return;
    }
    if (request === 'cancel-profile') profile.cancel();
    if (request === 'cancel-password') password.cancel();
    if (request === 'close') closeDrawer();
  };

  // Always in the drawer, and only its text changes: the confirmation boxes
  // appear already filled, which many screen readers do not announce, and they
  // go away by themselves. They are hidden from assistive technology, so the
  // message is said once. The wrong current password is said too: it is only a
  // text under its field, while the focus stays on the button. A new submit
  // clears it first, so a second wrong attempt is said again.
  let announcement = '';
  if (password.isEditing && password.errorReason === 'wrong-password') {
    announcement = WRONG_PASSWORD_MESSAGE;
  }
  if (profile.isUpdated) announcement = PROFILE_UPDATED_MESSAGE;
  if (password.isChanged) announcement = PASSWORD_CHANGED_MESSAGE;

  let content;
  if (account) {
    const isEditingAForm = profile.isEditing || password.isEditing;
    content = (
      <>
        <PersonalInfoSection
          account={account}
          editor={profile}
          isLocked={password.isEditing}
          onCancel={() => requestLeave('cancel-profile', profile.isDirty)}
        />
        <SecuritySection
          editor={password}
          isLocked={profile.isEditing}
          onCancel={() => requestLeave('cancel-password', password.isDirty)}
        />
        <DangerZoneSection
          isAdmin={isAdmin}
          isDisabled={isEditingAForm}
          onDelete={() => setIsConfirmingDeletion(true)}
        />
      </>
    );
  } else if (isError) {
    content = (
      <ContentState
        status="error"
        title="Something went wrong"
        text="We couldn’t load your profile data. Please try again later."
      />
    );
  } else if (isPending) {
    content = <ContentState status="loading" title="Loading profile…" />;
  }

  return (
    <>
      {/* Before the drawer on purpose: the effects of the dialogs run in this
          order, so on Discard the modal closes first and gives the focus back
          to the button in the drawer, and then the drawer closes and gives it
          to the badge that opened it. The other way round, the modal would take
          it back to a button that is already gone (see FormDrawer). */}
      <UnsavedChangesModal
        open={leaveRequest !== null || guard.isBlocked}
        onDiscard={discardChanges}
        onContinue={keepEditing}
      />
      {/* Outside the drawer, like the modal above: the events of a dialog
          inside another would reach the outer one. */}
      <DeleteAccountModal
        open={isConfirmingDeletion}
        onCancel={() => setIsConfirmingDeletion(false)}
      />
      <Drawer
        open={open}
        title="Your Profile"
        onClose={() => requestLeave('close', hasChanges)}
        // A click outside by mistake must not close it, or lose an edit.
        closeOnBackdropClick={false}
        // The sections have their own Cancel, but the X is the only way to
        // close the drawer on a phone.
        showCloseOnMobile
      >
        <div className={styles.content}>{content}</div>
        <VisuallyHiddenStatus>{announcement}</VisuallyHiddenStatus>
      </Drawer>
    </>
  );
};

export default ProfileDrawer;
