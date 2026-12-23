-- Tạo nhà và mời thành viên. Mã lỗi (message) được dịch sang tiếng Việt ở src/lib/errors.ts.

create function private.seed_config(hid uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.household_config (household_id, key, value) values
    (hid, 'features', '{"fund":true,"effort_points":true,"photo_proof":false,"swap_approval":false,"shopping":true,"morning_digest":true}'),
    (hid, 'schedule', '{"cycle_weeks":1,"run_dow":7,"run_at":"20:00","approve_by":"21:30","morning_digest_at":"07:00","bill_reminder_days":[3,1]}'),
    (hid, 'quiet_hours', '{"from":"23:00","to":"06:30"}'),
    (hid, 'algorithm', '{"balance":0.5,"repeat":2,"like":-1,"dislike":2}'),
    (hid, 'expense_rules', '{"default_split":"equal","fund_monthly_vnd":0,"categories":["Ăn uống","Điện nước","Đồ dùng","Internet","Khác"]}')
$$;
revoke execute on function private.seed_config(uuid) from public, authenticated;

create function private.hash_token(token text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(token, 'UTF8')), 'hex')
$$;
revoke execute on function private.hash_token(text) from public;

create function public.create_household(household_name text, display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare hid uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'insufficient_privilege';
  end if;
  if private.my_member_id() is not null then
    raise exception 'ALREADY_IN_HOUSEHOLD' using errcode = 'unique_violation';
  end if;
  insert into public.households (name) values (btrim($1)) returning id into hid;
  insert into public.members (household_id, user_id, display_name, role)
    values (hid, auth.uid(), btrim($2), 'admin');
  perform private.seed_config(hid);
  return hid;
end $$;

-- Trả token gốc đúng một lần.
create function public.create_invite(invite_role text default 'member') returns text
language plpgsql security definer set search_path = '' as $$
declare token text;
begin
  if not private.can('members.manage') then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  if invite_role <> 'member' and not private.is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = 'insufficient_privilege';
  end if;
  token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.household_invites (household_id, token_hash, role, created_by)
    values (private.my_household_id(), private.hash_token(token), invite_role, private.my_member_id());
  return token;
end $$;

-- Người chưa đăng nhập cũng xem được tên nhà nếu có token đúng.
create function public.get_invite(token text) returns table (household_name text, role text, status text)
language sql stable security definer set search_path = '' as $$
  select h.name, i.role,
    case when i.accepted_at is not null then 'used'
         when i.expires_at <= now() then 'expired'
         else 'valid' end
  from public.household_invites i join public.households h on h.id = i.household_id
  where i.token_hash = private.hash_token($1)
$$;

create function public.accept_invite(token text, display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.household_invites;
  mid uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'insufficient_privilege';
  end if;
  if private.my_member_id() is not null then
    raise exception 'ALREADY_IN_HOUSEHOLD' using errcode = 'unique_violation';
  end if;
  select * into inv from public.household_invites i
    where i.token_hash = private.hash_token($1) for update;
  if inv.id is null or inv.accepted_at is not null or inv.expires_at <= now() then
    raise exception 'INVITE_INVALID' using errcode = 'no_data_found';
  end if;
  -- Người từng bị vô hiệu hoá quay lại: dùng lại dòng cũ để giữ lịch sử.
  insert into public.members as m (household_id, user_id, display_name, role)
    values (inv.household_id, auth.uid(), btrim($2), inv.role)
    on conflict (household_id, user_id)
    do update set active = true, role = excluded.role, display_name = excluded.display_name
    returning m.id into mid;
  update public.household_invites set accepted_by = mid, accepted_at = now() where id = inv.id;
  return inv.household_id;
end $$;

revoke execute on function public.create_household(text, text), public.create_invite(text),
  public.accept_invite(text, text), public.get_invite(text) from public, anon;
grant execute on function public.create_household(text, text), public.create_invite(text),
  public.accept_invite(text, text) to authenticated;
grant execute on function public.get_invite(text) to anon, authenticated;
