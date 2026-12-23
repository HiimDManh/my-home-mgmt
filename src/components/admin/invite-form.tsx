"use client";

import { useState, useTransition } from "react";
import { createInvite } from "@/app/household-actions";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROLE_LABEL, type Role } from "@/lib/domain/permissions";

export function InviteForm({ roles }: { roles: Role[] }) {
  const [role, setRole] = useState<Role>("member");
  const [link, setLink] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const create = () =>
    startTransition(async () => {
      const result = await createInvite(role);
      setCopied(false);
      setLink(result.ok ? result.data : undefined);
      setError(result.ok ? undefined : result.error);
    });

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError("Không chép được tự động. Giữ vào link để chép.");
    }
  };

  return (
    <section aria-labelledby="invite" className="space-y-3">
      <div>
        <h2 id="invite" className="font-medium">Mời thành viên</h2>
        <p className="text-sm text-muted-foreground">Mỗi link dùng cho một người, hết hạn sau 7 ngày.</p>
      </div>
      <div className="flex gap-2">
        <select
          aria-label="Vai trò"
          value={role}
          onChange={(event) => {
            setRole(event.target.value as Role);
            setLink(undefined);
          }}
          className="h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {roles.map((value) => (
            <option key={value} value={value}>{ROLE_LABEL[value]}</option>
          ))}
        </select>
        <Button className="h-11 px-4" disabled={pending} onClick={create}>
          {pending ? "Đang tạo…" : "Tạo link"}
        </Button>
      </div>
      {link && (
        <div className="flex gap-2">
          <Input readOnly aria-label="Link mời" value={link} className="h-11" onFocus={(event) => event.target.select()} />
          <Button variant="outline" className="h-11 px-4" onClick={copy}>{copied ? "Đã chép" : "Chép"}</Button>
        </div>
      )}
      <FormError message={error} />
    </section>
  );
}
