"use client";

import { useOptimistic, useState } from "react";
import { setActive, setPermission, setRole } from "@/app/(tabs)/nha/quan-tri/actions";
import { SelectField } from "@/components/select-field";
import { FormError } from "@/components/text-field";
import { ToggleRow } from "@/components/toggle-row";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import type { AdminMember } from "@/lib/data/admin";
import { PERMISSION_KEYS, PERMISSIONS, ROLE_LABEL, ROLES, type PermissionKey } from "@/lib/domain/permissions";

type Props = { meId: string; isAdmin: boolean; members: AdminMember[] };

export function MemberList({ meId, isAdmin, members }: Props) {
  const groups = [
    { title: "Đang ở trong nhà", list: members.filter((member) => member.active) },
    { title: "Đã rời nhà", list: members.filter((member) => !member.active) },
  ];
  return groups.map(({ title, list }) => list.length > 0 && (
    <section key={title} className="space-y-2">
      <h2 className="font-medium">{title}</h2>
      <ul className="space-y-3">
        {list.map((member) => <MemberCard key={member.id} member={member} isMe={member.id === meId} isAdmin={isAdmin} />)}
      </ul>
    </section>
  ));
}

function MemberCard({ member, isMe, isAdmin }: { member: AdminMember; isMe: boolean; isAdmin: boolean }) {
  const { run, pending, error } = useAction();
  const [confirming, setConfirming] = useState(false);
  const [granted, setGranted] = useOptimistic(member.granted);
  const toggle = (key: PermissionKey, on: boolean) =>
    run(() => {
      setGranted(on ? [...granted, key] : granted.filter((item) => item !== key));
      return setPermission(member.id, key, on);
    });

  return (
    <li className="rounded-lg border">
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-4">
          <p className="min-w-0 font-medium break-words">
            {member.display_name}{isMe && <span className="font-normal text-muted-foreground"> (bạn)</span>}
            {member.phone && <a href={`tel:${member.phone}`} className="block py-1 text-sm font-normal text-primary underline-offset-4 hover:underline">{member.phone}</a>}
          </p>
          {!(isAdmin && member.active) && <span className="shrink-0 text-sm text-muted-foreground">{ROLE_LABEL[member.role]}</span>}
        </div>
        {isAdmin && member.active && (
          <SelectField
            label="Vai trò"
            aria-label={`Vai trò của ${member.display_name}`}
            value={member.role}
            disabled={pending}
            onChange={(event) => {
              const role = event.target.value;
              run(() => setRole(member.id, role));
            }}
          >
            {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
          </SelectField>
        )}
        <FormError message={error} />
        {!isMe && (isAdmin || member.role !== "admin") && (
          member.active ? (
            <Button
              variant={confirming ? "destructive" : "outline"}
              className="h-auto min-h-11 w-full whitespace-normal"
              disabled={pending}
              onClick={() => (confirming ? run(() => setActive(member.id, false), () => setConfirming(false)) : setConfirming(true))}
            >
              {confirming ? "Bấm lần nữa: việc sắp tới sẽ để trống, lịch sử và nợ vẫn giữ" : `Cho ${member.display_name} rời nhà`}
            </Button>
          ) : (
            <Button variant="outline" className="h-11 w-full" disabled={pending} onClick={() => run(() => setActive(member.id, true))}>
              Đưa {member.display_name} trở lại
            </Button>
          )
        )}
      </div>
      {isAdmin && member.active && member.role !== "admin" && (
        <details className="border-t">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <span>
              Quyền riêng
              <span className="block text-xs text-muted-foreground">
                {granted.length ? PERMISSION_KEYS.filter((key) => granted.includes(key)).map((key) => PERMISSIONS[key].label).join(", ") : "Chưa có quyền quản lý nào"}
              </span>
            </span>
          </summary>
          <ul className="divide-y border-t">
            {PERMISSION_KEYS.map((key) => (
              <ToggleRow key={key} {...PERMISSIONS[key]} checked={granted.includes(key)} disabled={pending} onChange={(on) => toggle(key, on)} />
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}
