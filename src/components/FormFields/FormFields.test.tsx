import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { FieldBinding } from '@/hooks/useForm/useForm';
import FormFields, { type FieldDescriptor } from './FormFields';

type Name = 'name' | 'category' | 'note';

const binding = (overrides: Partial<FieldBinding> = {}): FieldBinding => ({
  value: '',
  onChange: vi.fn(),
  onBlur: vi.fn(),
  hasError: false,
  ...overrides,
});

const DEFAULT_FIELDS: FieldDescriptor<Name>[] = [
  { kind: 'input', name: 'name', props: { label: 'Name' } },
  {
    kind: 'select',
    name: 'category',
    props: {
      label: 'Category',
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
  { kind: 'textarea', name: 'note', props: { label: 'Note' } },
];

const renderFields = (fields: Partial<Record<Name, FieldBinding>> = {}) =>
  render(
    <FormFields<Name>
      field={(name) => fields[name] ?? binding()}
      fields={DEFAULT_FIELDS}
    />,
  );

describe('FormFields', () => {
  it('renders a labelled control for each descriptor, in order', () => {
    renderFields();

    expect(screen.getByLabelText('Name')).toBeInstanceOf(HTMLInputElement);
    expect(screen.getByLabelText('Category')).toBeInstanceOf(HTMLSelectElement);
    expect(screen.getByLabelText('Note')).toBeInstanceOf(HTMLTextAreaElement);
  });

  it('passes the children of a select as its options', () => {
    renderFields();

    const options = Array.from(
      (screen.getByLabelText('Category') as HTMLSelectElement).options,
      (option) => option.value,
    );
    expect(options).toEqual(['makeup', 'skincare']);
  });

  it('shows the value of each field from its binding', () => {
    renderFields({
      name: binding({ value: 'Eye Palette' }),
      category: binding({ value: 'skincare' }),
      note: binding({ value: 'Warm neutrals' }),
    });

    expect(screen.getByLabelText('Name')).toHaveValue('Eye Palette');
    expect(screen.getByLabelText('Category')).toHaveValue('skincare');
    expect(screen.getByLabelText('Note')).toHaveValue('Warm neutrals');
  });

  it('sends changes and blur to the binding of each field', async () => {
    const name = binding();
    const category = binding({ value: 'makeup' });
    const note = binding();
    renderFields({ name, category, note });

    await userEvent.type(screen.getByLabelText('Name'), 'a');
    await userEvent.selectOptions(
      screen.getByLabelText('Category'),
      'skincare',
    );
    await userEvent.type(screen.getByLabelText('Note'), 'b');
    await userEvent.tab();

    expect(name.onChange).toHaveBeenCalledTimes(1);
    expect(category.onChange).toHaveBeenCalledTimes(1);
    expect(note.onChange).toHaveBeenCalledTimes(1);
    expect(note.onBlur).toHaveBeenCalled();
  });

  it('shows the error of a field under it on every control kind', () => {
    renderFields({
      name: binding({ hasError: true, error: 'Name is required' }),
      category: binding({ hasError: true, error: 'Pick a category' }),
      note: binding({ hasError: true, error: 'Note is too long' }),
    });

    for (const [label, message] of [
      ['Name', 'Name is required'],
      ['Category', 'Pick a category'],
      ['Note', 'Note is too long'],
    ] as const) {
      const control = screen.getByLabelText(label);
      expect(control).toHaveAttribute('aria-invalid', 'true');
      expect(control).toHaveAccessibleDescription(message);
    }
  });

  it('does not mark a field invalid without an error', () => {
    renderFields();

    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Note')).not.toHaveAttribute('aria-invalid');
  });

  it('passes the native props of a descriptor to its control', () => {
    const fields: FieldDescriptor<Name>[] = [
      {
        kind: 'input',
        name: 'name',
        props: { label: 'Name', maxLength: 100, required: true },
      },
    ];
    render(<FormFields<Name> field={() => binding()} fields={fields} />);

    expect(screen.getByLabelText('Name')).toHaveAttribute('maxlength', '100');
    expect(screen.getByLabelText('Name')).toBeRequired();
  });

  it('sets the name of each control from its descriptor', () => {
    renderFields();

    expect(screen.getByLabelText('Name')).toHaveAttribute('name', 'name');
    expect(screen.getByLabelText('Category')).toHaveAttribute(
      'name',
      'category',
    );
    expect(screen.getByLabelText('Note')).toHaveAttribute('name', 'note');
  });

  it('gives the input to the ref of its descriptor', () => {
    const inputRef = createRef<HTMLInputElement>();
    const fields: FieldDescriptor<Name>[] = [
      { kind: 'input', name: 'name', props: { label: 'Name', ref: inputRef } },
    ];
    render(<FormFields<Name> field={() => binding()} fields={fields} />);

    expect(inputRef.current).toBe(screen.getByLabelText('Name'));
  });
});
