"use client";

type Props = { label: string; note: string; checked: boolean; disabled: boolean; onChange: (checked: boolean) => void };

/** Một dòng bật/tắt, đặt trong `<ul>`. */
export function ToggleRow({ label, note, checked, disabled, onChange }: Props) {
  return (
    <li>
      <label className="flex min-h-14 items-center gap-4 px-4 py-2 text-sm">
        <span className="min-w-0 flex-1">
          {label}
          <span className="block text-xs text-muted-foreground">{note}</span>
        </span>
        <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      </label>
    </li>
  );
}
