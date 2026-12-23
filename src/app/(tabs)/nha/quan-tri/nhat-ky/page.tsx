import type { Metadata } from "next";
import { LogList } from "@/components/admin/log-list";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { requireMember } from "@/lib/auth";
import { getAuditLogs, LOG_LIMIT } from "@/lib/data/admin";
import { getMyPermissions } from "@/lib/data/config";
import { canUndo, describeLog } from "@/lib/domain/audit";
import { notificationTime } from "@/lib/domain/notifications";

export const metadata: Metadata = { title: "Nhật ký" };

export default async function AuditPage() {
  const me = await requireMember();
  const [{ logs, names }, permissions] = await Promise.all([getAuditLogs(), getMyPermissions()]);
  const nameOf = (id: string | null) => (id ? (names[id] ?? "") : "trống");
  const rows = logs.map((log) => ({
    id: log.id,
    actor: log.actor_id === me.id ? "Bạn" : log.actor_id ? nameOf(log.actor_id) : "App tự",
    ...describeLog(log, nameOf),
    time: notificationTime(log.created_at),
    undoneBy: log.undone_at ? (log.undone_by === me.id ? "Bạn" : nameOf(log.undone_by)) : null,
    canUndo: canUndo(log, me.role === "admin", permissions),
  }));
  return (
    <>
      <div>
        <BackLink href="/nha/quan-tri">Quản trị</BackLink>
        <PageTitle title="Nhật ký">
          {permissions.has("audit.view") ? "Mọi thay đổi trong nhà." : "Thay đổi của bạn, về bạn, hoặc thuộc mảng bạn quản lý."} Khoản chi thì sửa ở màn Chi tiêu.
        </PageTitle>
      </div>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có thay đổi nào.</p> : <LogList rows={rows} />}
      {rows.length === LOG_LIMIT && <p className="text-xs text-muted-foreground">Chỉ hiện {LOG_LIMIT} thay đổi gần nhất.</p>}
    </>
  );
}
