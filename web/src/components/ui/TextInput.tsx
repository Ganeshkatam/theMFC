import React, { useId } from "react";

export interface TextInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  errorText?: string;
}

export function TextInput({
  label,
  helperText,
  errorText,
  id,
  className = "",
  ...props
}: TextInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const isError = Boolean(errorText);
  const message = errorText || helperText;

  return (
    <div className={`flex flex-col gap-[6px] ${className}`}>
      <label
        htmlFor={inputId}
        className="font-sans text-[14px] font-medium leading-normal text-charcoal"
      >
        {label}
        {props.required && <span className="ml-0.5 text-error">*</span>}
      </label>

      <input
        id={inputId}
        aria-invalid={isError || undefined}
        className={`h-[44px] w-full rounded-[10px] border bg-white px-[12px] font-sans text-[14px] text-charcoal placeholder:text-grey/75 focus:outline-2 focus:outline-offset-0 focus:outline-saffron ${
          isError ? "border-[#b42332]" : "border-[#e7ded2]"
        }`}
        {...props}
      />

      {message && (
        <p
          className={`font-sans text-[12px] leading-normal ${
            isError ? "text-[#c62845]" : "text-grey"
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
