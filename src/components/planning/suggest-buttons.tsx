"use client";

import { suggestPlan } from "@/app/(tabs)/viec-nha/phan-cong/actions";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";

export function SuggestButtons() {
  const { run, pending, error } = useAction();
  return (
    <section aria-labelledby="suggest" className="space-y-2">
      <h2 id="suggest" className="font-medium">Tạo gợi ý</h2>
      <div className="flex gap-2">
        <Button variant="outline" className="h-11 flex-1" disabled={pending} onClick={() => run(() => suggestPlan("this"))}>Từ nay tới hết tuần</Button>
        <Button variant="outline" className="h-11 flex-1" disabled={pending} onClick={() => run(() => suggestPlan("next"))}>Tuần tới</Button>
      </div>
      <FormError message={error} />
    </section>
  );
}
