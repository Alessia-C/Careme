import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import DetailDrawer from '@/components/DetailDrawer/DetailDrawer';
import Feedback from '@/components/Feedback/Feedback';
import { useDetailMode } from '@/hooks/useDetailMode/useDetailMode';
import { useForm } from '@/hooks/useForm/useForm';
import { useProduct } from '@/hooks/useProduct/useProduct';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';
import {
  INVALID_FORM_FEEDBACK,
  RATE_LIMITED_FEEDBACK,
  SERVER_ERROR_TITLE,
} from '@/lib/feedbackMessages';
import { focusOnMount } from '@/lib/focusOnMount';
import {
  PRODUCT_FORM_RULES,
  productToFormValues,
  toProductInput,
} from '@/lib/products/productForm';
import {
  cacheUpdatedProduct,
  PRODUCTS_QUERY_KEY,
  updateProduct,
  type ProductListItem,
  type UpdateProductResult,
} from '@/lib/products/productsApi';
import ProductDetailView from './components/ProductDetailView/ProductDetailView';
import ProductEditForm from './components/ProductEditForm/ProductEditForm';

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
  const { product, isError, isNotFound, refetch } = useProduct(
    selected?.id ?? null,
  );
  const {
    status,
    isEditing,
    isUpdated,
    loaded,
    startEdit,
    endEdit,
    finishUpdate,
  } = useDetailMode({ data: product, isError, isNotFound });
  // The loaded product is the newest, if its name or brand changed elsewhere.
  const shown = loaded ?? selected;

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
      finishUpdate();
    },
  });

  const handleStartEdit = () => {
    if (!loaded) return;
    reset(productToFormValues(loaded));
    resetSubmit();
    startEdit();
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
  let editFeedback: ReactNode;
  // A refused save says it too, even when no field has been touched yet.
  if (hasValidationError || isInvalidAttempt) {
    editFeedback = <Feedback status="error" {...INVALID_FORM_FEEDBACK} />;
  } else if (errorReason) {
    editFeedback = <Feedback status="error" {...ERROR_FEEDBACK[errorReason]} />;
  }

  return (
    <DetailDrawer
      data-testid="product-detail-drawer"
      open={open}
      // A name that is missing still gives the dialog an accessible name.
      title={isEditing ? 'Update Product' : shown?.name || 'Product'}
      subtitle={isEditing ? undefined : shown?.brand}
      // Said once, when the product is there. The text comes from the list
      // item, which does not change while the drawer is open: leaving the edit
      // or saving must not say "loaded" again, and the update has its own
      // message.
      announcement={
        loaded && selected ? `${selected.name}, ${selected.brand}, loaded` : ''
      }
      noun="product"
      updatedMessage={UPDATED_MESSAGE}
      status={status}
      isEditing={isEditing}
      isUpdated={isUpdated}
      view={
        loaded && (
          <ProductDetailView product={loaded} feedback={updateFeedback} />
        )
      }
      renderEditForm={(onCancel) =>
        loaded && (
          <ProductEditForm
            field={field}
            nameRef={focusOnMount}
            onSubmit={handleSubmit}
            onCancel={onCancel}
            isSubmitDisabled={!isValid}
            isSubmitting={isSubmitting}
            feedback={editFeedback}
          />
        )
      }
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onStartEdit={handleStartEdit}
      onEndEdit={endEdit}
      onRetry={() => void refetch()}
      onClose={onClose}
      onDelete={loaded ? () => onDelete(loaded) : undefined}
    />
  );
};

export default ProductDetailDrawer;
