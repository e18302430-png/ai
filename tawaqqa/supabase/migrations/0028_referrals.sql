-- «🎁 هات 3 من دفعتك والترم ببلاش»: every student gets an invite link. When 3 friends who joined
-- through it have actually used the platform (an analysis, a tutor question, anything counted),
-- the inviter gets the whole term for free, once.
-- Safe to run more than once. Nothing is dropped.

alter table public.profiles add column if not exists ref_code text;
alter table public.profiles add column if not exists referred_by uuid references public.profiles(id) on delete set null;
alter table public.profiles add column if not exists referral_rewarded_at timestamptz;
create unique index if not exists profiles_ref_code_key on public.profiles(ref_code) where ref_code is not null;
create index if not exists profiles_referred_by_idx on public.profiles(referred_by) where referred_by is not null;

-- The student can't pick their own inviter or reset the reward flag by editing the profile directly.
create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_admin()
     and coalesce(current_setting('tawaqqa.trusted', true), '') <> '1' then
    new.role := old.role;
    new.plan := old.plan;
    new.paid_until := old.paid_until;
    new.status := old.status;
    new.suspended_reason := old.suspended_reason;
    new.max_devices := old.max_devices;
    new.email := old.email;
    new.provisional_used := old.provisional_used;
    new.ref_code := old.ref_code;
    new.referred_by := old.referred_by;
    new.referral_rewarded_at := old.referral_rewarded_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- My invite code (made on first use): 6 easy characters, no 0/O/1/I.
create or replace function public.my_ref_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select ref_code into c from public.profiles where id = auth.uid();
  if c is not null then return c; end if;
  loop
    c := '';
    for i in 1..6 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    begin
      perform set_config('tawaqqa.trusted', '1', true);
      update public.profiles set ref_code = c where id = auth.uid() and ref_code is null;
      perform set_config('tawaqqa.trusted', '', true);
      exit;
    exception when unique_violation then
      perform set_config('tawaqqa.trusted', '', true);
    end;
  end loop;
  return (select ref_code from public.profiles where id = auth.uid());
end $$;

-- A new student who opened someone's link: remember who invited them (only within 7 days of joining,
-- never yourself, never twice).
create or replace function public.claim_referral(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare inviter uuid;
begin
  if auth.uid() is null then return false; end if;
  select id into inviter from public.profiles where ref_code = upper(trim(p_code));
  if inviter is null or inviter = auth.uid() then return false; end if;
  perform set_config('tawaqqa.trusted', '1', true);
  update public.profiles set referred_by = inviter
   where id = auth.uid() and referred_by is null and created_at > now() - interval '7 days';
  perform set_config('tawaqqa.trusted', '', true);
  return found;
end $$;

-- My invites: how many joined, how many are active, and the reward (granted here the first time
-- 3 are active).
create or replace function public.my_referrals() returns jsonb
language plpgsql security definer set search_path = public as $$
declare joined int; active int; rewarded timestamptz;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select count(*) into joined from public.profiles where referred_by = auth.uid();
  select count(*) into active from public.profiles p
   where p.referred_by = auth.uid()
     and (exists (select 1 from public.analyses a where a.user_id = p.id)
          or exists (select 1 from public.usage_counters u where u.user_id = p.id and u.used > 0));
  select referral_rewarded_at into rewarded from public.profiles where id = auth.uid();
  if active >= 3 and rewarded is null then
    perform set_config('tawaqqa.trusted', '1', true);
    update public.profiles
       set referral_rewarded_at = now(), plan = 'all', paid_until = greatest(coalesce(paid_until, now()), public.term_end())
     where id = auth.uid();
    perform set_config('tawaqqa.trusted', '', true);
    rewarded := now();
  end if;
  return jsonb_build_object('joined', joined, 'active', active, 'goal', 3, 'rewarded', rewarded is not null);
end $$;

revoke execute on function public.my_ref_code() from public, anon;
revoke execute on function public.claim_referral(text) from public, anon;
revoke execute on function public.my_referrals() from public, anon;
grant execute on function public.my_ref_code() to authenticated;
grant execute on function public.claim_referral(text) to authenticated;
grant execute on function public.my_referrals() to authenticated;

insert into public.app_meta(key, value) values ('schema_version', '28') on conflict (key) do update set value = excluded.value, updated_at = now();

-- ✅ Check: should return «referrals | ok»
select 'referrals' as "الحاجة", case when to_regprocedure('public.my_referrals()') is not null then 'ok' else 'missing' end as "الحالة";
