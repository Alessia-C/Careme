import { useId, type ComponentProps } from 'react';
import FormField, { type FieldStatus } from '../FormField/FormField';
import fieldStyles from '../FormField/FormField.module.css';
import styles from './Textarea.module.css';

interface TextareaProps extends Omit<ComponentProps<'textarea'>, 'id'> {
  label: string;
  helperText?: string;
  status?: FieldStatus;
}

const Textarea = ({
  label,
  helperText,
  status = 'default',
  disabled,
  'aria-describedby': describedBy,
  ...rest
}: TextareaProps) => {
  const id = useId();
  // The helper text can be an error, so a description from the caller (a hint
  // that is always there) is joined to it instead of being replaced.
  const description =
    [describedBy, helperText ? `${id}-helper` : undefined]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <FormField
      id={id}
      label={label}
      status={status}
      disabled={disabled}
      helper={helperText}
    >
      <textarea
        {...rest}
        id={id}
        disabled={disabled}
        className={[fieldStyles.control, styles.textarea].join(' ')}
        aria-invalid={status === 'error' || undefined}
        aria-describedby={description}
      />
    </FormField>
  );
};

export default Textarea;
