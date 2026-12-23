"use client";

import { useState } from "react";
import { assignTask, claimTask, deleteOneOff, requestSwap, respondSwap, skipTask } from "@/app/(tabs)/viec-nha/actions";
import { SelectField } from "@/components/select-field";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Task } from "@/lib/data/board";
import { relativeDay } from "@/lib/domain/dates";
import type { ActionResult } from "@/lib/errors";
import { useBoard } from "./board-context";

export function TaskDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const { board, meId, canManage, today, error, pending, run, toggleDone, nameOf, points } = useBoard();
  const [helper, setHelper] = useState("");
  const [assignee, setAssignee] = useState(task.assignee_id ?? "");

  const members = board?.members.filter((member) => member.active) ?? [];
  const swap = board?.swaps.find((item) => item.instance_id === task.id);
  const done = task.status === "done";
  const mine = task.assignee_id === meId;
  const canDelete = task.chore_id === null && !done && (canManage || task.created_by === meId);

  const submit = async (action: () => Promise<ActionResult>) => {
    if (await run(action)) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader className="pr-10">
          <DialogTitle className="leading-snug break-words">{task.title}</DialogTitle>
          <DialogDescription>
            {[relativeDay(task.due_date, today), points(task.effort), nameOf(task.assignee_id)].filter(Boolean).join(" · ")}
          </DialogDescription>
        </DialogHeader>
        {task.reason && <p className="text-sm">{task.reason}</p>}

        {task.assignee_id === null ? (
          <Button className="h-11" disabled={pending} onClick={() => submit(() => claimTask(task.id))}>
            Nhận việc này
          </Button>
        ) : (
          (mine || canManage) && (
            <Button
              className="h-11"
              variant={done ? "outline" : "default"}
              onClick={() => {
                toggleDone(task.id, !done);
                onClose();
              }}
            >
              {done ? "Hoàn tác" : "Đánh dấu xong"}
            </Button>
          )
        )}

        {mine && !done && !swap && members.length > 1 && (
          <div className="flex items-end gap-2">
            <SelectField label="Nhờ làm hộ" className="flex-1" value={helper} onChange={(event) => setHelper(event.target.value)}>
              <option value="">Chọn người</option>
              {members.filter((member) => member.id !== meId).map((member) => (
                <option key={member.id} value={member.id}>{member.display_name}</option>
              ))}
            </SelectField>
            <Button variant="outline" className="h-11 px-4" disabled={!helper || pending} onClick={() => submit(() => requestSwap(task.id, helper))}>
              Gửi
            </Button>
          </div>
        )}

        {swap && (
          <div className="flex items-center justify-between gap-2">
            <p>{swap.status === "pending" ? `Đang chờ ${nameOf(swap.to_member)} trả lời.` : `${nameOf(swap.to_member)} đã đồng ý, đang chờ người quản lý lịch duyệt.`}</p>
            {swap.from_member === meId && (
              <Button variant="outline" className="h-11 px-4" disabled={pending} onClick={() => submit(() => respondSwap(swap.id, "cancelled"))}>
                Thôi nhờ
              </Button>
            )}
          </div>
        )}

        {canManage && !done && (
          <div className="flex items-end gap-2">
            <SelectField label="Giao cho" className="flex-1" value={assignee} onChange={(event) => setAssignee(event.target.value)}>
              <option value="">Để trống</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>{member.display_name}</option>
              ))}
            </SelectField>
            <Button
              variant="outline"
              className="h-11 px-4"
              disabled={pending || assignee === (task.assignee_id ?? "")}
              onClick={() => submit(() => assignTask(task.id, assignee || null))}
            >
              Giao
            </Button>
          </div>
        )}

        {canManage && !done && task.chore_id !== null && (
          <Button variant="outline" className="h-11" disabled={pending} onClick={() => submit(() => skipTask(task.id))}>
            Bỏ qua lần này
          </Button>
        )}

        {canDelete && (
          <Button variant="destructive" className="h-11" disabled={pending} onClick={() => submit(() => deleteOneOff(task.id))}>
            Xoá việc này
          </Button>
        )}
        <FormError message={error} />
      </DialogContent>
    </Dialog>
  );
}
