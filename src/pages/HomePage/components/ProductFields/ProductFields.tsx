import { useId, type Ref } from 'react';
import FormFields, {
  type FieldDescriptor,
} from '@/components/FormFields/FormFields';
import type { FieldBinding } from '@/hooks/useForm/useForm';
import type { ProductFieldName } from '@/lib/products/productForm';
import styles from './ProductFields.module.css';
import {
  PRODUCT_BRAND_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
  PRODUCT_NOTE_MAX_LENGTH,
} from '@shared/products';

interface ProductFieldsProps {
  // From `useForm().field`, with the rules of PRODUCT_FORM_RULES.
  field: (name: ProductFieldName) => FieldBinding;
  // To move the focus to the first field when the form appears.
  nameRef?: Ref<HTMLInputElement>;
  // The dialog moves the focus to it when it opens: see Dialog.
  autoFocusName?: boolean;
}

// The fields of a product, shared by the forms that add and update one.
const ProductFields = ({
  field,
  nameRef,
  autoFocusName,
}: ProductFieldsProps) => {
  // Unique per form: the add and edit forms can both be in the page.
  const noteWarningId = useId();
  const fields: FieldDescriptor<ProductFieldName>[] = [
    {
      kind: 'input',
      name: 'name',
      props: {
        ref: nameRef,
        'data-autofocus': autoFocusName || undefined,
        label: 'Name*',
        placeholder: 'Enter product name',
        autoComplete: 'off',
        maxLength: PRODUCT_NAME_MAX_LENGTH,
        required: true,
      },
    },
    {
      kind: 'input',
      name: 'brand',
      props: {
        label: 'Brand*',
        placeholder: 'Enter brand name',
        autoComplete: 'off',
        maxLength: PRODUCT_BRAND_MAX_LENGTH,
        required: true,
      },
    },
    {
      kind: 'select',
      name: 'category',
      props: {
        label: 'Category*',
        required: true,
        children: [
          <option key="makeup" value="makeup">
            Makeup
          </option>,
          <option key="skincare" value="skincare">
            Skincare
          </option>,
        ],
      },
    },
    {
      kind: 'select',
      name: 'status',
      props: {
        label: 'Status*',
        required: true,
        children: [
          <option key="new" value="new">
            New
          </option>,
          <option key="used" value="used">
            Used
          </option>,
          <option key="finished" value="finished">
            Finished
          </option>,
        ],
      },
    },
    {
      kind: 'textarea',
      name: 'note',
      props: {
        label: 'Note',
        placeholder: 'Enter notes…',
        'aria-describedby': noteWarningId,
        maxLength: PRODUCT_NOTE_MAX_LENGTH,
      },
    },
  ];

  return (
    <>
      <FormFields fields={fields} field={field} />
      {/* The note is free text: the privacy policy asks users to keep health
          and other sensitive data out of it. */}
      <p id={noteWarningId} className={styles.noteWarning}>
        Do not write health or other sensitive data in the note.
      </p>
    </>
  );
};

export default ProductFields;
