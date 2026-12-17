/** Large, forgiving form controls for owners who aren't used to forms. */

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline gap-2 text-base font-medium">
        {label}
        {hint && <span className="text-sm font-normal text-app-muted">({hint})</span>}
      </span>
      <span className="mt-2 block">{children}</span>
      {error && (
        <span role="alert" className="mt-2 block text-sm font-medium text-red-700">
          {error}
        </span>
      )}
    </label>
  );
}

export const inputClass = (invalid?: boolean) =>
  `block w-full rounded-2xl border-2 bg-card px-4 py-3.5 text-lg outline-none transition placeholder:text-app-muted/50 focus:border-brand ${
    invalid ? "border-red-600" : "border-line"
  }`;

export function Toggle({ name, label, defaultChecked, onChange }: { name: string; label: string; defaultChecked?: boolean; onChange?: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} onChange={(e) => onChange?.(e.target.checked)} className="peer sr-only" />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-line transition peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
      <span className="text-base">{label}</span>
    </label>
  );
}
