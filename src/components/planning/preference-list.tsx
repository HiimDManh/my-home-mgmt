"use client";

import { useOptimistic } from "react";
import { setPreference } from "@/app/(tabs)/nha/lich-rieng/actions";
import { FormError } from "@/components/text-field";
import { useAction } from "@/components/use-action";

type Props = { chores: { id: string; title: string }[]; preferences: Record<string, number> };

export function PreferenceList({ chores, preferences }: Props) {
  const [values, setValue] = useOptimistic(preferences, (current, change: { id: string; value: number }) => ({ ...current, [change.id]: change.value }));
  const { run, pending, error } = useAction();
  return (
    <section aria-labelledby="preferences" className="space-y-2">
      <h2 id="preferences" className="font-medium">Bạn thích làm việc nào</h2>
      <p className="text-sm text-muted-foreground">App ưu tiên việc bạn thích, nhưng vẫn chia đều công sức nên đôi khi bạn vẫn nhận việc không thích.</p>
      <FormError message={error} />
      {chores.length === 0 && <p className="text-sm text-muted-foreground">Nhà chưa có việc lặp lại nào.</p>}
      {chores.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {chores.map((chore) => (
            <li key={chore.id}>
              <label className="flex min-h-14 items-center gap-4 py-1.5 pr-1.5 pl-4 text-sm">
                <span className="min-w-0 flex-1 break-words">{chore.title}</span>
                <select
                  className="h-11 w-36 shrink-0 rounded-lg border bg-background px-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  value={values[chore.id] ?? 0}
                  disabled={pending}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    run(() => {
                      setValue({ id: chore.id, value });
                      return setPreference(chore.id, value === 0 ? null : value);
                    });
                  }}
                >
                  <option value={0}>Bình thường</option>
                  <option value={-1}>Thích</option>
                  <option value={2}>Không thích</option>
                </select>
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
