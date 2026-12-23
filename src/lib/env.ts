import { z } from "zod";

// Phải viết đủ process.env.X để Next thay thế lúc build.
export const env = z
  .object({
    supabaseUrl: z.url(),
    supabaseKey: z.string().min(1),
    siteUrl: z.url(),
  })
  .parse({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });
