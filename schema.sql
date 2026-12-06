-- همة: مخطط قاعدة البيانات (متعدد العائلات)


create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique,
  family_goal_title text default 'رحلة عائلية',
  family_goal_points int default 500,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.family_members (
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'parent' check (role in ('owner','parent')),
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index on public.family_members(user_id);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  birth_year int,
  avatar text default '🌟',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.children(family_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  title text not null,
  icon text default '⭐',
  motivation text,
  levels jsonb not null default '[{"label":"أنجز","points":5}]'::jsonb,
  min_age int,
  max_age int,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.tasks(family_id);

create table public.task_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  log_date date not null,
  level_label text not null,
  points int not null check (points >= 0 and points <= 1000),
  note text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (child_id, task_id, log_date)
);
create index on public.task_logs(family_id, log_date);

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  title text not null,
  period text not null default 'weekly' check (period in ('weekly','monthly','goal')),
  target_points int not null default 50,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.rewards(family_id);

create table public.reward_claims (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  reward_id uuid not null references public.rewards(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  period_key text not null,
  claimed_at timestamptz not null default now(),
  claimed_by uuid references auth.users(id) on delete set null,
  unique (reward_id, child_id, period_key)
);

-- عضوية العائلة
create or replace function public.is_family_member(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.family_members where family_id = fid and user_id = auth.uid());
$$;

alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.children enable row level security;
alter table public.tasks enable row level security;
alter table public.task_logs enable row level security;
alter table public.rewards enable row level security;
alter table public.reward_claims enable row level security;

create policy fam_select on public.families for select to authenticated using (public.is_family_member(id));
create policy fam_update on public.families for update to authenticated using (public.is_family_member(id)) with check (public.is_family_member(id));

create policy mem_select on public.family_members for select to authenticated using (public.is_family_member(family_id));
create policy mem_update_self on public.family_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mem_delete_self on public.family_members for delete to authenticated using (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['children','tasks','task_logs','rewards','reward_claims'] loop
    execute format('create policy %1$s_all on public.%1$s for all to authenticated using (public.is_family_member(family_id)) with check (public.is_family_member(family_id))', t);
  end loop;
end $$;

-- إنشاء عائلة مع مهام افتراضية
create or replace function public.create_family(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid; code text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  loop
    code := substr(translate(upper(encode(extensions.gen_random_bytes(9),'base64')),'+/=0O1IL','XYZ'),1,6);
    exit when length(code) = 6 and not exists (select 1 from families where invite_code = code);
  end loop;
  insert into families(name, invite_code, created_by) values (p_name, code, auth.uid()) returning id into fid;
  insert into family_members(family_id, user_id, display_name, role) values (fid, auth.uid(), p_display_name, 'owner');

  insert into tasks(family_id, title, icon, motivation, levels, sort) values
  (fid, 'الاستيقاظ الذاتي لصلاة الفجر', '🌅',
   'قال ﷺ: «من صلى الصبح فهو في ذمة الله» رواه مسلم',
   '[{"label":"استيقظ وحده قبل الأذان","points":10},{"label":"استيقظ وحده بعد الأذان","points":7},{"label":"استيقظ بعد إيقاظه","points":4},{"label":"صلّاها متأخرًا","points":2}]', 1),
  (fid, 'باقي الصلوات في وقتها', '🕌',
   'سُئل ﷺ: أي العمل أحب إلى الله؟ قال: «الصلاة على وقتها» متفق عليه',
   '[{"label":"الأربع في أول وقتها","points":10},{"label":"ثلاث صلوات","points":7},{"label":"صلاتان","points":4},{"label":"صلاة واحدة","points":2}]', 2),
  (fid, 'الورد من القرآن والأذكار', '📖',
   'قال ﷺ: «اقرؤوا القرآن فإنه يأتي يوم القيامة شفيعًا لأصحابه» رواه مسلم',
   '[{"label":"الورد كاملًا مع الأذكار","points":10},{"label":"الورد فقط","points":6},{"label":"الأذكار فقط","points":4},{"label":"جزء يسير","points":2}]', 3);

  insert into rewards(family_id, title, period, target_points) values
  (fid, 'مكافأة الأسبوع', 'weekly', 150),
  (fid, 'هدية الشهر', 'monthly', 600);
  return fid;
end $$;

create or replace function public.join_family(p_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select id into fid from families where invite_code = upper(trim(p_code));
  if fid is null then raise exception 'invalid code'; end if;
  insert into family_members(family_id, user_id, display_name, role)
  values (fid, auth.uid(), p_display_name, 'parent')
  on conflict (family_id, user_id) do update set display_name = excluded.display_name;
  return fid;
end $$;

create or replace function public.regenerate_invite_code(p_family uuid)
returns text language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not exists (select 1 from family_members where family_id = p_family and user_id = auth.uid() and role = 'owner') then
    raise exception 'not allowed';
  end if;
  loop
    code := substr(translate(upper(encode(extensions.gen_random_bytes(9),'base64')),'+/=0O1IL','XYZ'),1,6);
    exit when length(code) = 6 and not exists (select 1 from families where invite_code = code);
  end loop;
  update families set invite_code = code where id = p_family;
  return code;
end $$;

revoke execute on function public.create_family(text,text) from anon, public;
revoke execute on function public.join_family(text,text) from anon, public;
revoke execute on function public.regenerate_invite_code(uuid) from anon, public;
grant execute on function public.create_family(text,text) to authenticated;
grant execute on function public.join_family(text,text) to authenticated;
grant execute on function public.regenerate_invite_code(uuid) to authenticated;

-- مجاميع النقاط (تحترم صلاحيات الصفوف)
create view public.child_totals with (security_invoker = on) as
  select child_id, family_id, sum(points)::int as total from public.task_logs group by child_id, family_id;
grant select on public.child_totals to authenticated;

-- مزامنة لحظية بين الجهازين
alter publication supabase_realtime add table public.task_logs, public.children, public.tasks, public.rewards, public.reward_claims;
alter table public.task_logs replica identity full;
alter table public.reward_claims replica identity full;
