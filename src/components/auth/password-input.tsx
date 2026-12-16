"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  hint?: string;
  error?: string;
}

export function PasswordInput({
  label,
  hint,
  error,
  id,
  required,
  className = "",
  ...props
}: PasswordInputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={fieldId}
        className="block text-sm font-medium text-[#202820]"
      >
        {label}
        {required && (
          <span className="ml-1 text-[#8F1919]" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <div className="relative">
        <input
          id={fieldId}
          type={visible ? "text" : "password"}
          required={required}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          className={`w-full min-h-11 rounded-[6px] border bg-white pl-3.5 pr-12 py-2.5 text-base text-[#202820] placeholder:text-[#5F685F] transition-colors ${
            error
              ? "border-[#8F1919] focus:border-[#8F1919]"
              : "border-[#7E857D] hover:border-[#12372A] focus:border-[#12372A]"
          } ${className}`.trim()}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="absolute inset-y-0 right-1 my-auto inline-flex h-9 w-9 items-center justify-center rounded-[4px] text-[#4F584F] hover:bg-[#F2ECE0] hover:text-[#12372A] cursor-pointer"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {hint && !error && (
        <p id={hintId} className="text-xs text-[#4F584F]">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-[#8F1919]">
          {error}
        </p>
      )}
    </div>
  );
}
