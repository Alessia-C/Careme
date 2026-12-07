import type { ReactNode, SubmitEvent } from 'react';
import { useLeaveConfirmation } from '@/hooks/useLeaveConfirmation/useLeaveConfirmation';
import Drawer from '../Drawer/Drawer';
import DrawerForm from '../DrawerForm/DrawerForm';
import UnsavedChangesModal from '../UnsavedChangesModal/UnsavedChangesModal';

interface FormDrawerProps {
  open: boolean;
  // Names the drawer; its form gets the same name with a "-form" suffix.
  'data-testid': string;
  title: string;
  onClose: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  submitLabel: string;
  isSubmitDisabled: boolean;
  // A value differs from its initial one: leaving then asks the user first.
  isDirty: boolean;
  // While it is sent, leaving would hide the answer, so closing waits.
  isSubmitting?: boolean;
  // Messages (warnings, errors) shown under the fields.
  feedback?: ReactNode;
  // The fields.
  children: ReactNode;
}

// A drawer that is only a form: closing it is the same as Cancel. The caller
// only provides the fields and what happens on submit. With unsaved changes,
// every way of leaving (Cancel, X, Esc, backdrop, navigation) asks first.
const FormDrawer = ({
  open,
  'data-testid': testId,
  title,
  onClose,
  onSubmit,
  submitLabel,
  isSubmitDisabled,
  isDirty,
  isSubmitting = false,
  feedback,
  children,
}: FormDrawerProps) => {
  // The drawer stays mounted when closed, so a form that is not on screen
  // must not hold the user back.
  const { isAsking, requestLeave, keepEditing, discardChanges } =
    useLeaveConfirmation<'close'>({
      isGuarded: open && isDirty,
      isSubmitting,
      onLeave: () => onClose(),
    });

  const requestClose = () => requestLeave('close', isDirty);

  return (
    <>
      {/* Before the drawer on purpose: the effects of the dialogs run in this
          order, so on Discard the modal closes first and gives the focus back
          to the button in the drawer, and then the drawer closes and gives it
          to the button that opened it. The other way round, the modal would
          take it back to a button that is already gone. */}
      <UnsavedChangesModal
        open={isAsking}
        onDiscard={discardChanges}
        onContinue={keepEditing}
      />
      <Drawer
        open={open}
        title={title}
        onClose={requestClose}
        data-testid={testId}
      >
        <DrawerForm
          data-testid={`${testId}-form`}
          onSubmit={onSubmit}
          onCancel={requestClose}
          submitLabel={submitLabel}
          isSubmitDisabled={isSubmitDisabled}
          isSubmitting={isSubmitting}
          isCancelDisabled={isSubmitting}
          feedback={feedback}
        >
          {children}
        </DrawerForm>
      </Drawer>
    </>
  );
};

export default FormDrawer;
