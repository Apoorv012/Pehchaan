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
      <span className="label flex items-baseline gap-2">
        {label}
        {hint && <span className="hint font-normal">({hint})</span>}
      </span>
      <span className="mt-2 block">{children}</span>
      {error && (
        <span role="alert" className="mt-1.5 block text-sm font-medium text-[#c81e3a]">
          {error}
        </span>
      )}
    </label>
  );
}

export const inputClass = (invalid?: boolean) =>
  `input ${invalid ? "!border-[#e5484d]" : ""}`;

export function Toggle({ name, label, defaultChecked, onChange }: { name: string; label: string; defaultChecked?: boolean; onChange?: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-1">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} onChange={(e) => onChange?.(e.target.checked)} className="peer sr-only" />
      <span className="relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition peer-checked:after:translate-x-4" />
      <span className="text-base">{label}</span>
    </label>
  );
}
