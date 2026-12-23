"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { removeSubscription, saveSubscription, sendTest } from "@/app/(tabs)/nha/thong-bao/actions";
import { FormError } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import {
  canInstall, getPushStatus, getSubscription, install, subscribeInstallPrompt, subscribePush, type PushStatus,
} from "@/lib/pwa";

/** Bật/tắt thông báo trên máy đang dùng, hoặc chỉ cách để bật được. */
export function DeviceCard({ vapidKey, endpoints }: { vapidKey: string | null; endpoints: string[] }) {
  const [status, setStatus] = useState<PushStatus>();
  const [tested, setTested] = useState(false);
  const { run, pending, error } = useAction();
  const installable = useSyncExternalStore(subscribeInstallPrompt, canInstall, () => false);

  useEffect(() => {
    let current = true;
    getPushStatus(endpoints).then((next) => current && setStatus(next), console.error);
    return () => {
      current = false;
    };
  }, [endpoints]);

  const enable = () =>
    run(async () => {
      try {
        const subscription = await subscribePush(vapidKey!);
        if (!subscription) {
          setStatus(await getPushStatus(endpoints));
          return { ok: false, error: "Bạn chưa cho phép gửi thông báo." };
        }
        return await saveSubscription(subscription);
      } catch (cause) {
        console.error(cause);
        return { ok: false, error: "Máy này chưa bật được thông báo, thử lại sau." };
      }
    });

  const disable = () =>
    run(async () => {
      const subscription = await getSubscription();
      if (!subscription) return { ok: true, data: undefined };
      await subscription.unsubscribe();
      return removeSubscription(subscription.endpoint);
    }, () => setTested(false));

  return (
    <section aria-labelledby="device" className="space-y-3 rounded-lg border p-4">
      <h2 id="device" className="font-medium">Trên máy này</h2>
      {status === undefined && <p role="status" className="text-sm text-muted-foreground">Đang kiểm tra…</p>}
      {status === "ios-install" && <IosSteps />}
      {status === "ios-old" && (
        <p className="text-sm">
          iPhone, iPad cần iOS 16.4 trở lên mới nhận được thông báo. Vào Cài đặt → Cài đặt chung → Cập nhật phần mềm, rồi quay lại đây.
        </p>
      )}
      {status === "unsupported" && (
        <p className="text-sm">Trình duyệt này không nhận được thông báo. Trên Android, hãy mở app bằng Chrome.</p>
      )}
      {status === "denied" && (
        <p className="text-sm">
          Bạn đã chặn thông báo của Nhà Mình. Mở phần cài đặt thông báo của trình duyệt hoặc của app trên máy, cho phép lại, rồi tải lại trang này.
        </p>
      )}
      {(status === "off" || status === "on") && vapidKey === null && (
        <p className="text-sm">Nhà chưa cài đặt phần gửi thông báo. Nhắc nhở vẫn hiện trong danh sách bên dưới.</p>
      )}
      {status === "off" && vapidKey !== null && (
        <>
          <p className="text-sm">Bật để được nhắc việc, hoá đơn và khoản chi mới, kể cả khi không mở app.</p>
          <Button className="h-11 w-full" disabled={pending} onClick={enable}>Bật thông báo</Button>
        </>
      )}
      {status === "on" && (
        <>
          <p className="text-sm">Đang bật. Mỗi máy bật riêng.</p>
          <div className="flex gap-2">
            <Button className="h-11 flex-1" variant="outline" disabled={pending} onClick={() => run(sendTest, () => setTested(true))}>Gửi thử</Button>
            <Button className="h-11 flex-1" variant="outline" disabled={pending} onClick={disable}>Tắt</Button>
          </div>
          {tested && <p role="status" className="text-sm">Đã gửi, thông báo sẽ tới trong khoảng một phút.</p>}
        </>
      )}
      <FormError message={error} />
      {installable && (
        <Button className="h-11 w-full" variant="outline" onClick={install}>Cài app vào màn hình chính</Button>
      )}
    </section>
  );
}

function IosSteps() {
  return (
    <div className="space-y-2 text-sm">
      <p>Trên iPhone, iPad, cần thêm app vào màn hình chính thì mới nhận được thông báo:</p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Mở trang này bằng Safari.</li>
        <li>Bấm nút Chia sẻ (hình vuông có mũi tên lên; có máy nằm trong nút ⋯).</li>
        <li>Chọn “Thêm vào MH chính”, rồi bấm Thêm.</li>
        <li>Mở Nhà Mình từ biểu tượng mới, đăng nhập nếu được hỏi.</li>
        <li>Vào Nhà → Thông báo, bấm “Bật thông báo”.</li>
      </ol>
    </div>
  );
}
