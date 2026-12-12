import { useEffect, useRef, type ReactNode } from 'react';
import Button from '@/components/Button/Button';
import ContentState from '@/components/ContentState/ContentState';
import Drawer from '@/components/Drawer/Drawer';
import UnsavedChangesModal from '@/components/UnsavedChangesModal/UnsavedChangesModal';
import VisuallyHiddenStatus from '@/components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import type { DetailStatus } from '@/hooks/useDetailMode/useDetailMode';
import { useLeaveConfirmation } from '@/hooks/useLeaveConfirmation/useLeaveConfirmation';
import styles from './DetailDrawer.module.css';

// What asked to leave the edit with changes, so Discard knows where to go.
type LeaveRequest = 'cancel' | 'close';

interface DetailDrawerProps {
  open: boolean;
  // Names the drawer in tests and when debugging.
  'data-testid': string;
  title: string;
  subtitle?: string;
  // Said once, when the item is there. Empty until then.
  announcement: string;
  // What the drawer shows, in lower case ("product"): "Loading product…".
  noun: string;
  // Said, and shown by the page, once the item is saved.
  updatedMessage: string;
  // What useDetailMode says: the item is there, or the wait, or a failure.
  status: DetailStatus;
  isEditing: boolean;
  isUpdated: boolean;
  // The item, shown while it is not edited. Nothing while it is not ready.
  view: ReactNode;
  // The form: it gets the Cancel that asks before losing changes.
  renderEditForm: (onCancel: () => void) => ReactNode;
  isDirty: boolean;
  isSubmitting: boolean;
  onStartEdit: () => void;
  onEndEdit: () => void;
  onRetry: () => void;
  onClose: () => void;
  // Without it there is no Delete button: not every item can be deleted.
  onDelete?: () => void;
}

// A drawer that shows one item and lets it be edited. The page keeps what
// depends on the item (the request, the form, the texts); this keeps what is
// the same for every item: the leave confirmation, the focus, the messages for
// assistive technology and the choice of what to show.
const DetailDrawer = ({
  open,
  'data-testid': testId,
  title,
  subtitle,
  announcement,
  noun,
  updatedMessage,
  status,
  isEditing,
  isUpdated,
  view,
  renderEditForm,
  isDirty,
  isSubmitting,
  onStartEdit,
  onEndEdit,
  onRetry,
  onClose,
  onDelete,
}: DetailDrawerProps) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const updateButtonRef = useRef<HTMLButtonElement>(null);

  // Only the edit has changes to lose: the view is always left at once.
  const { isAsking, requestLeave, keepEditing, discardChanges } =
    useLeaveConfirmation<LeaveRequest>({
      isGuarded: isEditing && isDirty,
      isSubmitting,
      onLeave: (request) => {
        onEndEdit();
        if (request === 'close') onClose();
      },
    });

  // The button the user pressed is gone when the form closes, and the focus
  // would fall to the dialog: it goes to the button that took its place.
  const wasEditing = useRef(isEditing);
  useEffect(() => {
    if (wasEditing.current && !isEditing) {
      // Without the item the button is not there: the content takes the focus,
      // so it does not fall to the dialog.
      (updateButtonRef.current ?? contentRef.current)?.focus();
    }
    wasEditing.current = isEditing;
  }, [isEditing]);

  const handleCancel = () => requestLeave('cancel', isDirty);

  // Esc, the X and the backdrop.
  const handleDrawerClose = () => requestLeave('close', isEditing && isDirty);

  // "Try again" is replaced by the loader as soon as the request starts, and
  // the focus would fall to the page. It goes to the content, which stays.
  const retry = () => {
    onRetry();
    contentRef.current?.focus();
  };

  const loadingText = `Loading ${noun}…`;
  const capitalizedNoun = `${noun.charAt(0).toUpperCase()}${noun.slice(1)}`;

  let content;
  if (isEditing) {
    content = renderEditForm(handleCancel);
  } else if (status === 'not-found') {
    content = (
      <ContentState
        status="error"
        title={`${capitalizedNoun} not found`}
        text="It may no longer be available."
      />
    );
  } else if (status === 'error') {
    content = (
      <ContentState
        status="error"
        title={`We couldn’t load the ${noun}`}
        text="Please check your connection and try again."
      >
        <Button label="Try again" onClick={retry} size="large" fullWidth />
      </ContentState>
    );
  } else if (status === 'ready') {
    content = view;
  } else {
    // Hidden from assistive technology: it appears already filled, which many
    // screen readers do not read. The live region below says it instead.
    content = (
      <div aria-hidden="true">
        <ContentState status="loading" title={loadingText} />
      </div>
    );
  }

  return (
    <>
      {/* Before the drawer on purpose, as in FormDrawer: the effects of the
          dialogs run in this order, so on Discard the modal closes first, and
          then the drawer closes and gives the focus to the button that opened
          it. The other way round, the modal would take it back to a button
          that is already gone, and the focus would be lost. */}
      <UnsavedChangesModal
        open={isAsking}
        onDiscard={discardChanges}
        onContinue={keepEditing}
      />
      <Drawer
        data-testid={testId}
        open={open}
        title={title}
        subtitle={subtitle}
        onClose={handleDrawerClose}
        // No Cancel button here: on a phone the X is the only way to close it.
        showCloseOnMobile
        // A click outside by mistake must not close it, or lose an edit.
        closeOnBackdropClick={false}
        footer={
          status === 'ready' &&
          !isEditing && (
            <div className={styles.actions}>
              <Button
                label="Update"
                ref={updateButtonRef}
                onClick={onStartEdit}
              />
              {onDelete && (
                <Button
                  label="Delete"
                  variant="error"
                  appearance="outline"
                  onClick={onDelete}
                />
              )}
            </div>
          )
        }
      >
        {/* The focus can land here when the button it was on is gone: the
            name, the same as the title, tells where it is. */}
        <div
          ref={contentRef}
          tabIndex={-1}
          role="group"
          aria-label={title}
          className={styles.content}
        >
          {content}
        </div>
        {/* Always in the drawer, and only its text changes: the wait and then
            the item are said here, because they appear without a word to a
            screen reader. The error says itself (role alert). */}
        <VisuallyHiddenStatus>
          {status === 'loading' ? loadingText : announcement}
        </VisuallyHiddenStatus>
        {/* Its own region: the announcement of the item is not repeated when
            the view comes back after the update. Empty when the edit starts,
            so clearing it says nothing. */}
        <VisuallyHiddenStatus>
          {isUpdated ? updatedMessage : ''}
        </VisuallyHiddenStatus>
      </Drawer>
    </>
  );
};

export default DetailDrawer;
