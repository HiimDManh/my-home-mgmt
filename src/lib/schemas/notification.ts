import { z } from "zod";
import { NOTIFICATION_TYPES } from "@/lib/domain/notifications";

export const mutedTypesSchema = z.array(z.enum(NOTIFICATION_TYPES));

/** Dạng PushSubscription.toJSON() của trình duyệt. */
export const subscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1900),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
