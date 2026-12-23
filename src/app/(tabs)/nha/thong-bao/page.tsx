import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { PageTitle } from "@/components/centered-page";
import { DeviceCard } from "@/components/notifications/device-card";
import { NotificationList } from "@/components/notifications/notification-list";
import { TypeSettings } from "@/components/notifications/type-settings";
import { getNotificationPage } from "@/lib/data/notifications";

export const metadata: Metadata = { title: "Thông báo" };

export default async function NotificationsPage() {
  const { items, muted, endpoints, quiet, schedule, vapidKey } = await getNotificationPage();
  return (
    <>
      <div>
        <BackLink href="/nha">Nhà</BackLink>
        <PageTitle title="Thông báo" />
      </div>
      <DeviceCard vapidKey={vapidKey} endpoints={endpoints} />
      <NotificationList initial={items} />
      <TypeSettings muted={muted} schedule={schedule} quiet={quiet} />
    </>
  );
}
