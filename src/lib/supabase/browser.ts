"use client";

import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/lib/env";

/** Chỉ dùng để đọc và nghe realtime; ghi dữ liệu qua Server Action. */
export const getBrowserClient = () => createBrowserClient(env.supabaseUrl, env.supabaseKey);
