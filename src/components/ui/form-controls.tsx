import {
  useId,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

export interface FormLabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
  children: ReactNode;
}

export function FormLabel({
  required = false,
  className = "",
  children,
  ...props
}: FormLabelProps) {
  return (
    <label
      className={`block text-sm font-medium text-[#292D28] mb-1.5 ${className}`.trim()}
      {...props}
    >
      {children}
      {required && (
        <span className="ml-0.5 text-[#A61C1C]" aria-hidden="true">
          *
        </span>
      )}
    </label>
  );
}

export function FormHint({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <p id={id} className="mt-1 text-xs text-[#525951]">
      {children}
    </p>
  );
}

export function FormError({
  id,
  children,
}: {
  id: string;
  children?: ReactNode;
}) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs font-medium text-[#A61C1C]">
      {children}
    </p>
  );
}

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
}

export function TextInput({
  id,
  label,
  hint,
  error,
  required,
  className = "",
  ...props
}: TextInputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="w-full">
      <FormLabel htmlFor={fieldId} required={required}>
        {label}
      </FormLabel>
      <input
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`w-full min-h-12 rounded-[6px] border bg-white px-3.5 py-2.5 text-base text-[#292D28] placeholder:text-[#666E65] transition-colors disabled:bg-[#F4EFDF]/60 disabled:text-[#4F584F] ${
          error
            ? "border-[#A61C1C] bg-[#FDF9F9]"
            : "border-[#767C74] hover:border-[#204A35]"
        } ${className}`.trim()}
        {...props}
      />
      {hint && <FormHint id={hintId!}>{hint}</FormHint>}
      {error && <FormError id={errorId!}>{error}</FormError>}
    </div>
  );
}

export interface TextAreaFieldProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
}

export function TextAreaField({
  id,
  label,
  hint,
  error,
  required,
  rows = 4,
  className = "",
  ...props
}: TextAreaFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="w-full">
      <FormLabel htmlFor={fieldId} required={required}>
        {label}
      </FormLabel>
      <textarea
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`w-full rounded-[6px] border bg-white px-3.5 py-2.5 text-base text-[#292D28] placeholder:text-[#666E65] transition-colors ${
          error
            ? "border-[#A61C1C] bg-[#FDF9F9]"
            : "border-[#767C74] hover:border-[#204A35]"
        } ${className}`.trim()}
        {...props}
      />
      {hint && <FormHint id={hintId!}>{hint}</FormHint>}
      {error && <FormError id={errorId!}>{error}</FormError>}
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id?: string;
  label: string;
  options?: readonly SelectOption[];
  children?: ReactNode;
  hint?: string;
  error?: string;
}

export function SelectField({
  id,
  label,
  options,
  children,
  hint,
  error,
  required,
  className = "",
  ...props
}: SelectFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="w-full">
      <FormLabel htmlFor={fieldId} required={required}>
        {label}
      </FormLabel>
      <select
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`w-full min-h-12 rounded-[6px] border bg-white px-3.5 py-2.5 text-base text-[#292D28] transition-colors ${
          error
            ? "border-[#A61C1C] bg-[#FDF9F9]"
            : "border-[#767C74] hover:border-[#204A35]"
        } ${className}`.trim()}
        {...props}
      >
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
      {hint && <FormHint id={hintId!}>{hint}</FormHint>}
      {error && <FormError id={errorId!}>{error}</FormError>}
    </div>
  );
}
