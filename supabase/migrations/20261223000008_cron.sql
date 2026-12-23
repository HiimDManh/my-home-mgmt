-- Chạy định kỳ. Ba secret trong Vault do `npm run push:setup` ghi: push_url, push_secret, vapid_public_key.
-- Chưa có secret thì nhắc việc vẫn hiện trong app, chỉ chưa đẩy ra điện thoại.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create function private.secret(name text) returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = $1
$$;

-- Khoá công khai để trình duyệt đăng ký nhận push.
create function public.get_vapid_public_key() returns text
language sql stable security definer set search_path = '' as $$ select private.secret('vapid_public_key') $$;

create function private.dispatch_push() returns void
language plpgsql security definer set search_path = '' as $$
declare
  url text := private.secret('push_url');
begin
  if url is not null and exists (select 1 from public.notifications where send_after <= now()) then
    perform net.http_post(
      url := url,
      headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', private.secret('push_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000);
  end if;
end $$;

create function private.tick() returns void
language plpgsql security definer set search_path = '' as $$
declare hid uuid;
begin
  for hid in select id from public.households loop
    begin
      perform private.run_household(hid, now());
    exception when others then -- cấu hình sai ở một nhà không được chặn nhà khác
      raise warning 'run_household %: %', hid, sqlerrm;
    end;
  end loop;
  perform private.dispatch_push();
end $$;

create function private.cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from public.notifications where created_at < now() - interval '90 days';
  delete from cron.job_run_details where end_time < now() - interval '7 days';
$$;

revoke execute on all functions in schema private from public;
revoke execute on function public.get_vapid_public_key() from public, anon;
grant execute on function public.get_vapid_public_key() to authenticated;

select cron.schedule('nha-minh-tick', '* * * * *', 'select private.tick()');
select cron.schedule('nha-minh-cleanup', '17 20 * * *', 'select private.cleanup()');
