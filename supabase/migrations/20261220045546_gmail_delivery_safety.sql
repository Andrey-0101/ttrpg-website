-- Never automatically reclaim a Gmail request with an unknown result.
-- Keep the recipient lookup inside a narrowly scoped function. No directory export.
create or replace function public.news_claim(batch text) returns jsonb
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
    elsif job.status='sending' then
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

create or replace function public.news_finish(job_id uuid, claim_id uuid, outcome text) returns void
language sql security invoker set search_path = '' as $$
  update project_news.deliveries set status=case when outcome='retry' and attempts<5 then 'pending'
    when outcome='review' then 'review' when outcome='accepted' then 'accepted' else 'failed' end,
    available_at=now()+make_interval(secs=>power(2,attempts)::int)
  where id=job_id and lease=claim_id and status='sending'
$$;
