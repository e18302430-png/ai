-- «💬 أوضة الدفعة»: an anonymous room for each batch (same faculty + year, or same Thanaweya/Azhar track)
-- plus one room for all students. Nobody sees who wrote what: the server hands out a nickname per room
-- (e.g. «🦊 ثعلب 27») and never sends user ids to students. Only admins can see the author, for abuse.
-- Written and read by the server only (service role); RLS lets admins read for moderation.
-- Safe to run more than once. Nothing is dropped.

create table if not exists public.room_posts (
  id          uuid primary key default gen_random_uuid(),
  room        text not null check (char_length(room) between 3 and 120),
  user_id     uuid not null references auth.users(id) on delete cascade,
  subject     text not null default '' check (char_length(subject) <= 60),
  body        text not null check (char_length(body) between 3 and 1200),
  replies     int not null default 0,
  votes       int not null default 0,
  reports     int not null default 0,
  solved      uuid,                         -- the reply the asker marked as the answer
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  last_at     timestamptz not null default now()  -- bumped by each reply (sorting «النشيط»)
);
create index if not exists room_posts_room on public.room_posts(room, last_at desc) where not hidden;
create index if not exists room_posts_user on public.room_posts(user_id, created_at desc);

create table if not exists public.room_replies (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.room_posts(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete cascade,   -- null = «🤖 توقّع»
  body        text not null check (char_length(body) between 1 and 4000),
  votes       int not null default 0,
  reports     int not null default 0,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists room_replies_post on public.room_replies(post_id, created_at);

-- One vote / one report per student per post or reply.
create table if not exists public.room_marks (
  user_id    uuid not null references auth.users(id) on delete cascade,
  target     uuid not null,
  kind       text not null check (kind in ('vote', 'report')),
  reason     text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, target, kind)
);

alter table public.room_posts enable row level security;
alter table public.room_replies enable row level security;
alter table public.room_marks enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'room_posts' and policyname = 'admin room posts') then
    create policy "admin room posts" on public.room_posts for select using (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'room_replies' and policyname = 'admin room replies') then
    create policy "admin room replies" on public.room_replies for select using (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'room_marks' and policyname = 'admin room marks') then
    create policy "admin room marks" on public.room_marks for select using (public.is_admin());
  end if;
end $$;

-- Counters kept in one statement so two students tapping at once never lose a count.
create or replace function public.room_bump(p_table text, p_id uuid, p_col text, p_by int)
returns int language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if p_table = 'post' and p_col in ('replies', 'votes', 'reports') then
    execute format('update public.room_posts set %I = greatest(0, %I + $1)%s where id = $2 returning %I', p_col, p_col,
      case when p_col = 'replies' and p_by > 0 then ', last_at = now()' else '' end, p_col) into v using p_by, p_id;
  elsif p_table = 'reply' and p_col in ('votes', 'reports') then
    execute format('update public.room_replies set %I = greatest(0, %I + $1) where id = $2 returning %I', p_col, p_col, p_col) into v using p_by, p_id;
  end if;
  return coalesce(v, 0);
end $$;
revoke execute on function public.room_bump(text, uuid, text, int) from public, anon, authenticated;

insert into public.app_meta(key, value) values ('schema_version', '31') on conflict (key) do update set value = excluded.value, updated_at = now();

-- ✅ Check: should return 3 rows, all «ok»
select t as "الحاجة", case when to_regclass('public.' || t) is not null then 'ok' else 'missing' end as "الحالة"
from unnest(array['room_posts', 'room_replies', 'room_marks']) as t;
