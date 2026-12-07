import type { ComponentProps } from 'react';
import Select from '@/components/Select/Select';
import Textarea from '@/components/Textarea/Textarea';
import ValidatedInput from '@/components/ValidatedInput/ValidatedInput';
import type { FieldStatus } from '@/components/FormField/FormField';
import type { FieldBinding } from '@/hooks/useForm/useForm';

// Value, change, blur and error come from the binding, so they are not props.
type InputFieldProps = Omit<ComponentProps<typeof ValidatedInput>, 'field'> & {
  // Set by the dialogs that focus the first field: see Dialog.
  'data-autofocus'?: true;
};
type SelectFieldProps = Omit<
  ComponentProps<typeof Select>,
  'value' | 'onChange' | 'onBlur' | 'status' | 'helperText'
>;
type TextareaFieldProps = Omit<
  ComponentProps<typeof Textarea>,
  'value' | 'onChange' | 'onBlur' | 'status' | 'helperText'
>;

// One descriptor per control. `name` is the field of the form and goes to the
// control as its native `name`; `props` are the native props of the control.
export type FieldDescriptor<Name extends string> =
  | { kind: 'input'; name: Name; props: InputFieldProps }
  | { kind: 'select'; name: Name; props: SelectFieldProps }
  | { kind: 'textarea'; name: Name; props: TextareaFieldProps };

export interface FormFieldsProps<Name extends string> {
  fields: FieldDescriptor<Name>[];
  // From `useForm().field`.
  field: (name: Name) => FieldBinding;
}

interface BoundControlProps {
  value: string;
  onChange: FieldBinding['onChange'];
  onBlur: FieldBinding['onBlur'];
  status: FieldStatus;
  helperText?: string;
}

// Select and Textarea have no useForm wrapper like ValidatedInput: this maps
// the binding to the props they take.
const toBoundControlProps = (binding: FieldBinding): BoundControlProps => ({
  value: binding.value,
  onChange: binding.onChange,
  onBlur: binding.onBlur,
  status: binding.hasError ? 'error' : 'default',
  helperText: binding.error,
});

const renderField = <Name extends string>(
  descriptor: FieldDescriptor<Name>,
  field: (name: Name) => FieldBinding,
) => {
  const { name } = descriptor;
  switch (descriptor.kind) {
    case 'input':
      return (
        <ValidatedInput
          key={name}
          {...descriptor.props}
          name={name}
          field={field(name)}
        />
      );
    case 'select':
      return (
        <Select
          key={name}
          {...descriptor.props}
          name={name}
          {...toBoundControlProps(field(name))}
        />
      );
    case 'textarea':
      return (
        <Textarea
          key={name}
          {...descriptor.props}
          name={name}
          {...toBoundControlProps(field(name))}
        />
      );
  }
};

// The fields of a form, rendered from a list of descriptors. It is only the
// presentation: the <form>, the submit and the dirty tracking stay in the form.
const FormFields = <Name extends string>({
  fields,
  field,
}: FormFieldsProps<Name>) => (
  <>{fields.map((descriptor) => renderField(descriptor, field))}</>
);

export default FormFields;
