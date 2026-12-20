create schema project_news;
revoke all on schema project_news from public, anon, authenticated;
grant usage on schema project_news to service_role;

create table project_news.preferences (
  user_id uuid primary key references auth.users on delete cascade,
  enabled boolean not null,
  locale text not null check (locale in ('ru','en')),
  token uuid not null unique default gen_random_uuid()
);
create table project_news.posts (
  id uuid primary key,
  title_ru text not null check (length(trim(title_ru)) between 1 and 200),
  title_en text not null check (length(trim(title_en)) between 1 and 200),
  body_ru text not null check (length(trim(body_ru)) between 1 and 50000),
  body_en text not null check (length(trim(body_en)) between 1 and 50000),
  published_at timestamptz
);
create table project_news.launch (
  singleton boolean primary key default true check (singleton),
  cutoff timestamptz not null,
  started_at timestamptz
);
create table project_news.deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references project_news.preferences on delete cascade,
  event text not null,
  subject text,
  body text,
  locale text not null,
  status text not null default 'pending' check (status in ('pending','sending','accepted','skipped','failed','review')),
  attempts integer not null default 0,
  first_attempt timestamptz,
  lease uuid,
  available_at timestamptz not null default now(),
  unique(user_id,event)
);
create index news_due on project_news.deliveries(event,available_at) where status in ('pending','sending');
alter table project_news.preferences enable row level security;
alter table project_news.posts enable row level security;
alter table project_news.launch enable row level security;
alter table project_news.deliveries enable row level security;
create view project_news.accounts as
  select id,email,created_at,email_confirmed_at,deleted_at,raw_user_meta_data->>'locale' as locale
  from auth.users;
grant select on project_news.accounts to service_role;
grant select, insert, update on project_news.preferences, project_news.posts, project_news.deliveries to service_role;
grant select, update(started_at) on project_news.launch to service_role;

-- Capture the checkbox only on account creation. Later metadata edits carry no authority.
create function project_news.register() returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  if jsonb_typeof(new.raw_user_meta_data->'project_news') = 'boolean' then
    insert into project_news.preferences(user_id,enabled,locale)
    values(new.id,new.raw_user_meta_data->'project_news' = 'true'::jsonb,
      case when new.raw_user_meta_data->>'news_locale' = 'ru' then 'ru' else 'en' end);
  end if;
  return new;
end $$;
revoke all on function project_news.register() from public, anon, authenticated;
create trigger register_project_news after insert on auth.users
for each row execute function project_news.register();

create function public.news_feed() returns table(
  title_ru text,title_en text,body_ru text,body_en text,published_at timestamptz
) language sql stable security invoker set search_path = '' as $$
  select title_ru,title_en,body_ru,body_en,published_at from project_news.posts
  where published_at is not null order by published_at desc,id
$$;

create function public.news_preference(account uuid, choice boolean default null, lang text default null)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if choice is not null then
    insert into project_news.preferences as p(user_id,enabled,locale) values(account,choice,lang)
    on conflict(user_id) do update set enabled=choice,locale=lang,
      token=case when choice and not p.enabled then gen_random_uuid() else p.token end;
    if not choice then
      update project_news.deliveries set status='skipped' where user_id=account and status in ('pending','sending');
    end if;
  end if;
  return coalesce((select enabled from project_news.preferences where user_id=account),false);
end $$;

create function public.news_unsubscribe(secret uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare account uuid;
begin
  update project_news.preferences set enabled=false where token=secret returning user_id into account;
  update project_news.deliveries set status='skipped' where user_id=account and status in ('pending','sending');
end $$;

create function public.news_publish(post_id uuid, content jsonb, publish boolean) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into project_news.posts(id,title_ru,title_en,body_ru,body_en)
  values(post_id,content->>'title_ru',content->>'title_en',content->>'body_ru',content->>'body_en')
  on conflict(id) do update set title_ru=excluded.title_ru,title_en=excluded.title_en,
    body_ru=excluded.body_ru,body_en=excluded.body_en;
  if publish then
    update project_news.posts set published_at=now() where id=post_id and published_at is null;
    if found then
      insert into project_news.deliveries(user_id,event,locale,subject,body)
      select p.user_id,post_id::text,p.locale,content->>('title_'||p.locale),content->>('body_'||p.locale)
      from project_news.preferences p join project_news.accounts u on u.id=p.user_id
      where p.enabled and u.email_confirmed_at is not null and u.deleted_at is null and nullif(u.email,'') is not null
      for update of p;
    end if;
  end if;
end $$;

create function public.news_control(test_account uuid, control_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into project_news.deliveries(user_id,event,locale)
    select user_id,'control-'||control_id::text,locale from project_news.preferences
    where user_id=test_account and enabled on conflict do nothing;
end $$;

create function public.news_launch_count() returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from project_news.accounts u join project_news.launch l on u.created_at < l.cutoff
  where u.email_confirmed_at is not null and u.deleted_at is null and nullif(u.email,'') is not null
    and l.started_at is null and not exists (select 1 from project_news.preferences p where p.user_id=u.id)
$$;

create function public.news_launch(expected integer) returns void
language plpgsql security invoker set search_path = '' as $$
declare boundary timestamptz; added integer;
begin
  select cutoff into strict boundary from project_news.launch where singleton for update;
  update project_news.launch set started_at=now() where started_at is null;
  if not found then return; end if;
  with enrolled as (
    insert into project_news.preferences(user_id,enabled,locale)
    select id,true,case when locale='en' then 'en' else 'ru' end
    from project_news.accounts where created_at < boundary and email_confirmed_at is not null
      and deleted_at is null and nullif(email,'') is not null
    on conflict(user_id) do nothing returning user_id,locale
  )
  insert into project_news.deliveries(user_id,event,locale) select user_id,'launch',locale from enrolled;
  get diagnostics added = row_count;
  if added is distinct from expected then raise exception 'recount required'; end if;
end $$;

-- Keep the recipient lookup inside a narrowly scoped function. No directory export.
create function public.news_claim(batch text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare job project_news.deliveries; recipient text; link uuid;
begin
  loop
    select * into job from project_news.deliveries
    where event=batch and status in ('pending','sending') and available_at<=clock_timestamp()
    order by available_at,id limit 1 for update skip locked;
    if not found then return null; end if;
    select u.email,p.token into recipient,link from project_news.preferences p join project_news.accounts u on u.id=p.user_id
    where p.user_id=job.user_id and p.enabled and u.email_confirmed_at is not null and u.deleted_at is null;
    if nullif(recipient,'') is null then
      update project_news.deliveries set status='skipped' where id=job.id;
    elsif job.first_attempt < now()-interval '23 hours' then
      update project_news.deliveries set status='review' where id=job.id;
    else
      update project_news.deliveries set status='sending',lease=gen_random_uuid(),attempts=attempts+1,
        first_attempt=coalesce(first_attempt,now()),available_at=now()+interval '2 minutes'
      where id=job.id returning * into job;
      return jsonb_build_object('id',job.id,'lease',job.lease,'attempts',job.attempts,
        'email',recipient,'token',link,'locale',job.locale,'subject',job.subject,'body',job.body);
    end if;
  end loop;
end $$;

create function public.news_finish(job_id uuid, claim_id uuid, outcome text) returns void
language sql security invoker set search_path = '' as $$
  update project_news.deliveries set status=case when outcome='retry' and attempts<5 then 'pending'
    when outcome='accepted' then 'accepted' else 'failed' end,
    available_at=now()+make_interval(secs=>power(2,attempts)::int)
  where id=job_id and lease=claim_id and status='sending'
$$;

create function public.news_report(batch text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('total',count(*),'accepted',count(*) filter(where status='accepted'),
    'skipped',count(*) filter(where status='skipped'),'failed',count(*) filter(where status='failed'),
    'review',count(*) filter(where status='review'),'pending',count(*) filter(where status in ('pending','sending')))
  from project_news.deliveries where event=batch
$$;

do $$
declare fn regprocedure;
begin
  foreach fn in array array['public.news_feed()'::regprocedure,'public.news_preference(uuid,boolean,text)'::regprocedure,
    'public.news_unsubscribe(uuid)'::regprocedure,'public.news_publish(uuid,jsonb,boolean)'::regprocedure,
    'public.news_launch_count()'::regprocedure,'public.news_launch(integer)'::regprocedure,
    'public.news_claim(text)'::regprocedure,'public.news_finish(uuid,uuid,text)'::regprocedure,
    'public.news_control(uuid,uuid)'::regprocedure,'public.news_report(text)'::regprocedure] loop
    execute format('revoke all on function %s from public, anon, authenticated',fn);
    execute format('grant execute on function %s to service_role',fn);
  end loop;
end $$;
