import { useQueryClient } from '@tanstack/react-query';
import Feedback from '@/components/Feedback/Feedback';
import FormDrawer from '@/components/FormDrawer/FormDrawer';
import { useForm } from '@/hooks/useForm/useForm';
import { useSubmit } from '@/hooks/useSubmit/useSubmit';
import {
  INVALID_FORM_FEEDBACK,
  PRODUCTS_LIMIT_MESSAGE,
  RATE_LIMITED_MESSAGE,
} from '@/lib/feedbackMessages';
import { PRODUCT_FORM_RULES, toProductInput } from '@/lib/products/productForm';
import {
  createProduct,
  PRODUCTS_LIST_QUERY_KEY,
  type CreateProductResult,
} from '@/lib/products/productsApi';
import ProductFields from '@/pages/HomePage/components/ProductFields/ProductFields';

const ERROR_DESCRIPTIONS = {
  failed: 'We couldn’t add the product. Please try again.',
  'rate-limited': RATE_LIMITED_MESSAGE,
  'limit-reached': PRODUCTS_LIMIT_MESSAGE,
};

interface AddProductDrawerProps {
  open: boolean;
  onClose: () => void;
}

// The form state lives here, so the page remounts this component (key) each
// time the drawer opens: what the user typed before is never shown again.
const AddProductDrawer = ({ open, onClose }: AddProductDrawerProps) => {
  const queryClient = useQueryClient();
  const { values, isValid, isDirty, field } = useForm(PRODUCT_FORM_RULES, {
    category: 'makeup',
    status: 'new',
  });
  const { isSubmitting, errorReason, isInvalidAttempt, handleSubmit } =
    useSubmit({
      isValid,
      action: async (): Promise<CreateProductResult> => {
        const input = toProductInput(values);
        if (!input) {
          return { ok: false, reason: 'failed' };
        }
        const result = await createProduct(input);
        // The page did not know the limit was reached (another tab added the
        // last product): refresh the lists so its Add button is disabled.
        if (!result.ok && result.reason === 'limit-reached') {
          void queryClient.invalidateQueries({
            queryKey: PRODUCTS_LIST_QUERY_KEY,
          });
        }
        return result;
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: PRODUCTS_LIST_QUERY_KEY,
        });
        // Straight to onClose, not through the drawer's own close request: the
        // values are still there (the form is dirty), but they were just saved,
        // so there is nothing to ask about.
        onClose();
      },
    });

  // A refused submit says why it was refused; a failure of the server says
  // what failed. Only one of the two is shown.
  let feedback;
  if (isInvalidAttempt) {
    feedback = <Feedback status="error" {...INVALID_FORM_FEEDBACK} />;
  } else if (errorReason) {
    feedback = (
      <Feedback
        status="error"
        title="Something went wrong"
        description={ERROR_DESCRIPTIONS[errorReason]}
      />
    );
  }

  return (
    <FormDrawer
      data-testid="add-product-drawer"
      open={open}
      title="Add Product"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel={isSubmitting ? 'Adding…' : 'Add Product'}
      isSubmitDisabled={!isValid}
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      feedback={feedback}
    >
      <ProductFields field={field} autoFocusName />
    </FormDrawer>
  );
};

export default AddProductDrawer;
