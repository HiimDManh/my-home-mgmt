import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Results } from "@electric-sql/pglite";

const root = join(import.meta.dirname, "..");

// Phần tối thiểu của Supabase mà migration cần: role, auth, cron, net, vault, default privileges.
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create publication supabase_realtime;
  create schema extensions;
  create schema cron;
  create table cron.job_run_details (end_time timestamptz);
  create table cron.job (jobname text, schedule text, command text);
  create function cron.schedule(text, text, text) returns bigint language sql as
    $$ insert into cron.job values ($1, $2, $3); select 1::bigint $$;
  create schema net;
  create table net.calls (url text, headers jsonb);
  create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer) returns bigint
    language sql as $$ insert into net.calls values (url, headers); select 1::bigint $$;
  create schema vault;
  create table vault.decrypted_secrets (name text, decrypted_secret text);
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    instance_id uuid, id uuid primary key, aud text, role text, email text unique,
    encrypted_password text, email_confirmed_at timestamptz, raw_app_meta_data jsonb,
    raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`;

/** Postgres nhúng đã chạy toàn bộ migration (và seed nếu cần). */
export async function createDb({ seed = false } = {}) {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const dir = join(root, "migrations");
  for (const file of readdirSync(dir).sort()) {
    // PGlite không có pg_cron và pg_net; đã giả lập ở trên.
    await db.exec(readFileSync(join(dir, file), "utf8").replace(/^create extension.*$/gm, ""));
  }
  if (seed) await db.exec(readFileSync(join(root, "seed.sql"), "utf8"));
  return db;
}

/** Chạy SQL như một request PostgREST của người dùng; `null` = chưa đăng nhập. */
export function as(db: PGlite, userId: string | null) {
  return <T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<Results<T>> =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
      await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
      return tx.query<T>(sql, params);
    });
}
