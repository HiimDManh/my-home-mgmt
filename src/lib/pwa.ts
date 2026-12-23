"use client";

import { detectDevice } from "@/lib/domain/notifications";

/** Sự kiện riêng của Chrome/Edge, chưa có trong kiểu DOM chuẩn. */
type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const setInstallPrompt = (event: InstallPromptEvent | null) => {
  installPrompt = event;
  listeners.forEach((listener) => listener());
};

/** Gọi một lần khi app mở: đăng ký service worker và giữ lại lời mời cài app của trình duyệt. */
export function startPwa() {
  const onPrompt = (event: Event) => {
    event.preventDefault();
    setInstallPrompt(event as InstallPromptEvent);
  };
  const onInstalled = () => setInstallPrompt(null);
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(console.error);
  }
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export const subscribeInstallPrompt = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const canInstall = () => installPrompt !== null;
export async function install() {
  const event = installPrompt;
  setInstallPrompt(null); // mỗi lời mời chỉ dùng được một lần
  await event?.prompt();
}

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);

export const currentDevice = () => detectDevice(navigator.userAgent, navigator.maxTouchPoints);

const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export type PushStatus = "ios-old" | "ios-install" | "unsupported" | "denied" | "off" | "on";

export async function getSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** `endpoints`: các máy server đang gửi cho tài khoản này. */
export async function getPushStatus(endpoints: string[]): Promise<PushStatus> {
  const device = currentDevice();
  if (device.tooOld) return "ios-old";
  if (device.ios && !isStandalone()) return "ios-install";
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const subscription = await getSubscription();
  return subscription && endpoints.includes(subscription.endpoint) ? "on" : "off";
}

/** Phải gọi ngay trong lúc xử lý cú chạm, nếu không Safari chặn hộp thoại xin quyền. */
export async function subscribePush(vapidKey: string): Promise<PushSubscriptionJSON | null> {
  if ((await Notification.requestPermission()) !== "granted") return null;
  const registration = await navigator.serviceWorker.ready;
  // Đăng ký cũ có thể gắn với khoá hoặc tài khoản khác.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const base64 = vapidKey.replace(/-/g, "+").replace(/_/g, "/");
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)),
  });
  return subscription.toJSON();
}
