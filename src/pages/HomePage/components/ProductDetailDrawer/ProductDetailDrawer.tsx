import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import Button from '../../../../components/Button/Button';
import ContentState from '../../../../components/ContentState/ContentState';
import Drawer from '../../../../components/Drawer/Drawer';
import Feedback from '../../../../components/Feedback/Feedback';
import UnsavedChangesModal from '../../../../components/UnsavedChangesModal/UnsavedChangesModal';
import VisuallyHiddenStatus from '../../../../components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import { useForm } from '../../../../hooks/useForm/useForm';
import { useProduct } from '../../../../hooks/useProduct/useProduct';
import { useSubmit } from '../../../../hooks/useSubmit/useSubmit';
import { useLeaveConfirmation } from '@/hooks/useLeaveConfirmation/useLeaveConfirmation';
import {
  RATE_LIMITED_FEEDBACK,
  SERVER_ERROR_TITLE,
} from '@/lib/feedbackMessages';
import { focusOnMount } from '../../../../lib/focusOnMount';
import {
  PRODUCT_FORM_RULES,
  productToFormValues,
  toProductInput,
} from '../../../../lib/productForm';
import {
  cacheUpdatedProduct,
  PRODUCTS_QUERY_KEY,
  updateProduct,
  type ProductListItem,
  type UpdateProductResult,
} from '../../../../lib/productsApi';
import ProductDetailView from './components/ProductDetailView/ProductDetailView';
import ProductEditForm from './components/ProductEditForm/ProductEditForm';
import styles from './ProductDetailDrawer.module.css';

const SERVER_ERROR = {
  title: SERVER_ERROR_TITLE,
  description:
    'Something went wrong — We couldn’t save your product. Please try again.',
};

// A product that is gone (not-found) is shown like any other failure: the
// detail is asked again, so the drawer then says it is not available.
const ERROR_FEEDBACK = {
  failed: SERVER_ERROR,
  'not-found': SERVER_ERROR,
  'rate-limited': RATE_LIMITED_FEEDBACK,
};

// The fields that show an error of their own: the others are selects.
const VALIDATED_FIELDS = ['name', 'brand', 'note'] as const;

// Said, and shown, once the product is saved.
const UPDATED_MESSAGE = 'Product updated successfully';

// What asked to leave the edit with changes, so Discard knows where to go.
type LeaveRequest = 'cancel' | 'close';

interface ProductDetailDrawerProps {
  open: boolean;
  // The product as the list shows it: its name and brand are the title and
  // the subtitle from the first moment, and what is loaded takes over.
  selected: ProductListItem | null;
  onClose: () => void;
  onDelete: (product: ProductListItem) => void;
}

// Detail of one product, which can be edited. The page gives it a new key on
// every open, so the cached product is shown at once and asked again when it
// is stale, and the view or edit state starts over.
const ProductDetailDrawer = ({
  open,
  selected,
  onClose,
  onDelete,
}: ProductDetailDrawerProps) => {
  const queryClient = useQueryClient();
  const { product, isPending, isError, isNotFound, refetch } = useProduct(
    selected?.id ?? null,
  );
  const contentRef = useRef<HTMLDivElement>(null);
  const updateButtonRef = useRef<HTMLButtonElement>(null);

  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [isUpdated, setIsUpdated] = useState(false);
  // Without the product there is nothing to edit, even if the form is open.
  const isEditing = mode === 'edit' && product !== undefined;
  // A failed request wins over the cached product: if it was removed from
  // another tab, the drawer must not keep showing it. Except while editing:
  // a refetch that fails must not take the form, and what was typed in it,
  // away. Saving tells the user if the product is gone.
  const loaded = isError && !isEditing ? undefined : product;
  // The loaded product is the newest, if its name or brand changed elsewhere.
  const shown = loaded ?? selected;

  const endEdit = () => setMode('view');

  const { values, isValid, isDirty, reset, field } =
    useForm(PRODUCT_FORM_RULES);
  const {
    isSubmitting,
    errorReason,
    isInvalidAttempt,
    handleSubmit,
    reset: resetSubmit,
  } = useSubmit({
    isValid,
    action: async (): Promise<UpdateProductResult> => {
      const input = toProductInput(values);
      if (!loaded || !input) {
        return { ok: false, reason: 'failed' };
      }
      const result = await updateProduct(loaded.id, input);
      // The product is gone: the lists and the detail are asked again, and
      // once the edit ends the drawer says it is not available.
      if (!result.ok && result.reason === 'not-found') {
        void queryClient.invalidateQueries({ queryKey: PRODUCTS_QUERY_KEY });
      }
      return result;
    },
    onSuccess: ({ product: updated }) => {
      cacheUpdatedProduct(queryClient, updated);
      setIsUpdated(true);
      endEdit();
    },
  });
  // Only the edit has changes to lose: the view is always left at once.
  const { isAsking, requestLeave, keepEditing, discardChanges } =
    useLeaveConfirmation<LeaveRequest>({
      isGuarded: isEditing && isDirty,
      isSubmitting,
      onLeave: (request) => {
        endEdit();
        if (request === 'close') onClose();
      },
    });

  // The button the user pressed is gone when the form closes, and the focus
  // would fall to the dialog: it goes to the button that took its place.
  const previousMode = useRef(mode);
  useEffect(() => {
    if (previousMode.current === 'edit' && mode === 'view') {
      // Without the product the button is not there: the content takes the
      // focus, so it does not fall to the dialog.
      (updateButtonRef.current ?? contentRef.current)?.focus();
    }
    previousMode.current = mode;
  }, [mode]);

  const startEdit = () => {
    if (!loaded) return;
    reset(productToFormValues(loaded));
    resetSubmit();
    setIsUpdated(false);
    setMode('edit');
  };

  const handleCancel = () => requestLeave('cancel', isDirty);

  // Esc, the X and the backdrop.
  const handleDrawerClose = () => requestLeave('close', isEditing && isDirty);

  // "Try again" is replaced by the loader as soon as the request starts, and
  // the focus would fall to the page. It goes to the content, which stays.
  const retry = () => {
    void refetch();
    contentRef.current?.focus();
  };

  const updateFeedback = isUpdated && (
    // Said by the live region of the drawer: this box appears already filled.
    <div aria-hidden="true">
      <Feedback status="success" title={UPDATED_MESSAGE} />
    </div>
  );

  const hasValidationError = VALIDATED_FIELDS.some(
    (name) => field(name).hasError,
  );
  let editFeedback;
  // A refused save says it too, even when no field has been touched yet.
  if (hasValidationError || isInvalidAttempt) {
    editFeedback = (
      <Feedback
        status="error"
        title="Validation Error"
        description="Please fix the errors"
      />
    );
  } else if (errorReason) {
    editFeedback = <Feedback status="error" {...ERROR_FEEDBACK[errorReason]} />;
  }

  let content;
  if (loaded && isEditing) {
    content = (
      <ProductEditForm
        field={field}
        nameRef={focusOnMount}
        onSubmit={handleSubmit}
        onCancel={handleCancel}
        isSubmitDisabled={!isValid}
        isSubmitting={isSubmitting}
        feedback={editFeedback}
      />
    );
  } else if (isError) {
    content = isNotFound ? (
      <ContentState
        status="error"
        title="Product not found"
        text="It may no longer be available."
      />
    ) : (
      <ContentState
        status="error"
        title="We couldn’t load the product"
        text="Please check your connection and try again."
      >
        <Button label="Try again" onClick={retry} size="large" fullWidth />
      </ContentState>
    );
  } else if (loaded) {
    content = <ProductDetailView product={loaded} feedback={updateFeedback} />;
  } else if (isPending) {
    content = <ContentState status="loading" title="Loading product…" />;
  }

  // Said once, when the product is there. The text comes from the list item,
  // which does not change while the drawer is open: leaving the edit or saving
  // must not say "loaded" again, and the update has its own message.
  const announcement =
    loaded && selected ? `${selected.name}, ${selected.brand}, loaded` : '';

  return (
    <>
      <Drawer
        data-testid="product-detail-drawer"
        open={open}
        // A name that is missing still gives the dialog an accessible name.
        title={isEditing ? 'Update Product' : shown?.name || 'Product'}
        subtitle={isEditing ? undefined : shown?.brand}
        onClose={handleDrawerClose}
        // No Cancel button here: on a phone the X is the only way to close it.
        showCloseOnMobile
        // A click outside by mistake must not close it, or lose an edit.
        closeOnBackdropClick={false}
        footer={
          loaded &&
          !isEditing && (
            <div className={styles.actions}>
              <Button
                label="Update"
                ref={updateButtonRef}
                onClick={startEdit}
              />
              <Button
                label="Delete"
                variant="error"
                appearance="outline"
                onClick={() => onDelete(loaded)}
              />
            </div>
          )
        }
      >
        <div ref={contentRef} tabIndex={-1} className={styles.content}>
          {content}
        </div>
        {/* Always in the drawer, and only its text changes: the loader and
            the error say themselves what they are, but the product appears
            without a word to a screen reader. */}
        <VisuallyHiddenStatus>{announcement}</VisuallyHiddenStatus>
        {/* Its own region: the product's announcement is not repeated when the
            view comes back after the update. Empty when the edit starts, so
            clearing it says nothing. */}
        <VisuallyHiddenStatus>
          {isUpdated ? UPDATED_MESSAGE : ''}
        </VisuallyHiddenStatus>
      </Drawer>
      <UnsavedChangesModal
        open={isAsking}
        onDiscard={discardChanges}
        onContinue={keepEditing}
      />
    </>
  );
};

export default ProductDetailDrawer;
