import type { ReactNode } from "react";

type Control = { name: string; "aria-invalid": boolean; "aria-describedby": string | undefined };
type Props = { name: string; label: string; error?: string; idPrefix?: string; children: (control: Control) => ReactNode };

/** A labelled control with its error message wired up for screen readers. */
export function Field({ name, label, error, idPrefix = "", children }: Props) {
  const errorId = `${idPrefix}${name}-error`;
  return (
    <label>
      {label}
      {children({ name, "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined })}
      {error && <span className="field-error" id={errorId}>{error}</span>}
    </label>
  );
}
