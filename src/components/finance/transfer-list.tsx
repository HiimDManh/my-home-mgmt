"use client";

import { useState } from "react";
import { cancelTransfer, getPaymentQr, recordTransfer, respondTransfer, type PaymentQr } from "@/app/(tabs)/chi-tieu/actions";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/components/use-action";
import type { PendingSettlement } from "@/lib/data/finance";
import type { Transfer } from "@/lib/domain/ledger";
import { formatVnd } from "@/lib/domain/money";

type Props = { meId: string; names: Record<string, string>; transfers: Transfer[]; pending: PendingSettlement[]; canConfirmAll: boolean };

export function TransferList({ meId, names, transfers, pending, canConfirmAll }: Props) {
  const [paying, setPaying] = useState<{ transfer: Transfer; qr: PaymentQr }>();
  const { run, pending: busy, error } = useAction();
  const nameOf = (id: string) => (id === meId ? "Bạn" : names[id]);
  const sentence = ({ from, to, amount }: Transfer, verb: string) => (
    <p className="min-w-0 text-sm">
      {nameOf(from)} {verb} {to === meId ? "bạn" : names[to]}
      <span className="block text-base font-medium tabular-nums">{formatVnd(amount)}</span>
    </p>
  );
  // Phần của mình đứng trước.
  const mineFirst = [...transfers].sort((a, b) => Number(b.from === meId || b.to === meId) - Number(a.from === meId || a.to === meId));

  return (
    <>
      <FormError message={error} />
      {pending.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-medium">Chờ xác nhận</h2>
          <ul className="divide-y rounded-lg border">
            {pending.map((item) => (
              <li key={item.id} className="space-y-3 p-4">
                {sentence(item, "đã chuyển cho")}
                {item.to === meId || canConfirmAll ? (
                  <div className="flex gap-2">
                    <Button className="h-11 flex-1" disabled={busy} onClick={() => run(() => respondTransfer(item.id, true))}>Đã nhận tiền</Button>
                    <Button variant="outline" className="h-11 flex-1" disabled={busy} onClick={() => run(() => respondTransfer(item.id, false))}>Chưa nhận</Button>
                  </div>
                ) : item.from === meId ? (
                  <Button variant="outline" className="h-11 w-full" disabled={busy} onClick={() => run(() => cancelTransfer(item.id))}>Tôi chưa chuyển, huỷ</Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-medium">Cần chuyển</h2>
        {mineFirst.length === 0 ? (
          <p className="text-sm text-muted-foreground">Không ai cần chuyển thêm khoản nào.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {mineFirst.map((transfer) => (
              <li key={`${transfer.from}-${transfer.to}`} className="flex items-center justify-between gap-4 p-4">
                {sentence(transfer, "chuyển cho")}
                {transfer.from === meId && (
                  <Button
                    className="h-11 px-4"
                    disabled={busy}
                    onClick={() => run(() => getPaymentQr(transfer.to, transfer.amount), (qr) => setPaying({ transfer, qr }))}
                  >
                    Trả tiền
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <Dialog open={!!paying} onOpenChange={(open) => !open && setPaying(undefined)}>
        {paying && <PayDialog {...paying} name={names[paying.transfer.to]} onClose={() => setPaying(undefined)} />}
      </Dialog>
    </>
  );
}

function PayDialog({ transfer, qr, name, onClose }: { transfer: Transfer; qr: PaymentQr; name: string; onClose: () => void }) {
  const { run, pending, error } = useAction();
  return (
    <DialogContent>
      <DialogHeader className="pr-10">
        <DialogTitle>Chuyển {formatVnd(transfer.amount)} cho {name}</DialogTitle>
        <DialogDescription>
          {qr
            ? `${qr.bank}${qr.accountName ? ` · ${qr.accountName}` : ""}. Quét mã bằng app ngân hàng, số tiền đã điền sẵn.`
            : `${name} chưa khai tài khoản ngân hàng. Nhờ ${name} thêm ở tab Nhà, mục Hồ sơ, hoặc trả tiền mặt.`}
        </DialogDescription>
      </DialogHeader>
      {qr && (
        // Nền trắng cố định để máy quét đọc được cả khi giao diện tối.
        // eslint-disable-next-line @next/next/no-img-element -- ảnh có số tài khoản, không cho đi qua bộ tối ưu ảnh
        <img src={qr.url} alt={`Mã VietQR chuyển ${formatVnd(transfer.amount)} cho ${name}`} width={240} height={240} referrerPolicy="no-referrer" className="mx-auto size-60 rounded-lg bg-white object-contain p-2" />
      )}
      <Button className="h-11" disabled={pending} onClick={() => run(() => recordTransfer(transfer.to, transfer.amount), onClose)}>
        Tôi đã chuyển
      </Button>
      <p className="text-muted-foreground">Nợ được trừ khi {name} xác nhận đã nhận.</p>
      <FormError message={error} />
    </DialogContent>
  );
}
