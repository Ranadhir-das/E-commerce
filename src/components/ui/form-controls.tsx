import type {
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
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
  id: string;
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
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="w-full">
      <FormLabel htmlFor={id} required={required}>
        {label}
      </FormLabel>
      <input
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`w-full min-h-12 rounded-[6px] border bg-white px-3.5 py-2.5 text-base text-[#292D28] placeholder:text-[#666E65] transition-colors ${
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
  id: string;
  label: string;
  options: readonly SelectOption[];
  hint?: string;
  error?: string;
}

export function SelectField({
  id,
  label,
  options,
  hint,
  error,
  required,
  className = "",
  ...props
}: SelectFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="w-full">
      <FormLabel htmlFor={id} required={required}>
        {label}
      </FormLabel>
      <select
        id={id}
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
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      {hint && <FormHint id={hintId!}>{hint}</FormHint>}
      {error && <FormError id={errorId!}>{error}</FormError>}
    </div>
  );
}
