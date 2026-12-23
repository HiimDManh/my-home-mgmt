// Gửi các thông báo đang chờ trong hàng đợi. Cron gọi mỗi phút khi có việc (migration 8).
// Nội dung và thời điểm gửi do database quyết định; ở đây chỉ chuyển đi.
import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";

type Subscription = { id: string; endpoint: string; keys: { p256dh: string; auth: string } };
type Claimed = { id: string; type: string; payload: { title: string; body: string; url: string }; subscriptions: Subscription[] };

const need = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Thiếu ${name}`);
  return value;
};

const url = need("SUPABASE_URL");
const secret = need("PUSH_SECRET");
const vapidDetails = {
  subject: url, // máy chủ push cần một địa chỉ liên hệ; không dùng email cá nhân
  publicKey: need("VAPID_PUBLIC_KEY"),
  privateKey: need("VAPID_PRIVATE_KEY"),
};
const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
const db = createClient(url, keys ? JSON.parse(keys).default : need("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function send(subscription: Subscription, message: string): Promise<"sent" | "dead" | "failed"> {
  try {
    const request = webpush.generateRequestDetails(subscription, message, { vapidDetails, TTL: 6 * 3600 });
    const response = await fetch(request.endpoint, {
      method: "POST",
      headers: request.headers as Record<string, string>,
      body: request.body,
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (response.ok) return "sent";
    if (response.status === 404 || response.status === 410) return "dead";
    console.error("push", new URL(subscription.endpoint).host, response.status);
  } catch (error) {
    console.error("push", error instanceof Error ? error.message : error);
  }
  return "failed";
}

Deno.serve(async (request) => {
  if (request.headers.get("x-push-secret") !== secret) return new Response("Unauthorized", { status: 401 });

  const { data, error } = await db.rpc("claim_notifications", { batch: 50 });
  if (error) {
    console.error("claim", error.message);
    return new Response("claim failed", { status: 500 });
  }

  const sent: string[] = [];
  const dead = new Set<string>();
  await Promise.all((data as Claimed[]).map(async ({ id, payload, subscriptions }) => {
    const message = JSON.stringify({ id, ...payload });
    const results = await Promise.all(subscriptions.map(async (subscription) => {
      const result = await send(subscription, message);
      if (result === "dead") dead.add(subscription.id);
      return result;
    }));
    // Một máy đã nhận là xong, để máy đó không bị báo lặp khi gửi lại.
    if (results.includes("sent")) sent.push(id);
  }));

  const done = await db.rpc("complete_notifications", { sent, dead_subscriptions: [...dead] });
  if (done.error) {
    console.error("complete", done.error.message);
    return new Response("complete failed", { status: 500 });
  }
  return Response.json({ claimed: data.length, sent: sent.length, dead: dead.size });
});
