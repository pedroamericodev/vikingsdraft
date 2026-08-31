import type { ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const nativeSelectClass =
  "h-8 w-full min-w-0 border border-input bg-bg px-2 text-sm text-text outline-none scheme-dark transition-colors focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

export function NativeSelect({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(nativeSelectClass, className)} {...props} />;
}

/** Label + controle + erro. `label` em eyebrow para manter a densidade do admin. */
export function Field({
  label,
  htmlFor,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={htmlFor} className="vl-eyebrow">
        {label}
        {required ? <span className="text-brand"> *</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : hint ? (
        <p className="text-xs text-text-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-line-strong pt-5 first:border-t-0 first:pt-0">
      <legend className="vl-title mb-4 text-xl">{title}</legend>
      <div className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
