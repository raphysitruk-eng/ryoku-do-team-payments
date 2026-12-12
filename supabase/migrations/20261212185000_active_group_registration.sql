create table public.rd_active_groups(
 source_key text not null, branch text not null, cohort text not null, primary key(source_key,branch,cohort));
alter table public.rd_active_groups enable row level security;
revoke all on public.rd_active_groups from public,anon,authenticated;
create function public.rd_sync_groups(secret text, roster jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if length(coalesce(secret,''))<32 or jsonb_typeof(roster) is distinct from 'array' or jsonb_array_length(roster)>15000 then raise exception 'invalid roster';end if;
 perform public.sync_grade_roster(secret,'[]'::jsonb);
 delete from public.rd_active_groups where source_key is not null;
 insert into public.rd_active_groups
 select distinct x.source_key,case x.branch when 'הרצוג' then 'herzog' when 'אגמים' then 'agamim' end,
 case when x.branch='אגמים' or x.title like 'גיל: 5 עד 8 %' then 'beginners'
 when x.title like 'גיל: 9 עד 12 %' then 'advanced'
 when x.title like 'גיל: 12 עד 15 %' then 'youth'
 when x.title like 'גיל: 16+ %' then 'adults' end
 from jsonb_to_recordset(roster) x(source_key text,branch text,title text)
 where x.source_key ~ '^[0-9a-f]{64}$' and
 ((x.branch='הרצוג' and x.title like any(array['גיל: 5 עד 8 %','גיל: 9 עד 12 %','גיל: 12 עד 15 %','גיל: 16+ %']))
 or (x.branch='אגמים' and x.title like any(array['גיל: 4 עד 6 %','גיל: 7 עד 9 %'])));
 get diagnostics n=row_count;return n;
end $$;
revoke all on function public.rd_sync_groups(text,jsonb) from public,authenticated;
grant execute on function public.rd_sync_groups(text,jsonb) to anon;
alter table public.rd_dates add column cohort text check(cohort in ('beginners','advanced','youth','adults'));
create function public.rd_enroll_active() returns trigger language plpgsql security definer set search_path='' as $$
declare person text; slot public.rd_dates; matched integer; src text;
begin
 if new.registration_status='cancelled' then return new;end if;
 if tg_op='UPDATE' and old.registration_status<>'cancelled' then
  if (new.full_name,new.branch,new.group_name) is distinct from (old.full_name,old.branch,old.group_name) then raise check_violation;end if;
  return new;
 end if;
 perform pg_advisory_xact_lock(42173101);
 select count(*),min(r.id),min(r.source_key) into matched,person,src
 from public.grade_exam_roster r join public.rd_active_groups a using(source_key)
 where not r.archived and a.branch=new.branch and a.cohort=new.group_name
 and lower(regexp_replace(trim(r.first_name||' '||r.last_name),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(new.full_name),'[[:space:]]+',' ','g'));
 if matched<>1 then raise check_violation using message='INVALID';end if;
 select * into slot from public.rd_dates d where d.enabled and d.cohort=new.group_name and now()>=d.opens and now()<d.closes order by starts limit 1 for update;
 if not found or (select count(*) from public.rd_plan p join public.grade_exam_registrations g on g.id=p.reg where p.event_id=slot.id and g.registration_status<>'cancelled' and p.reg<>new.id)>=slot.capacity
 or exists(select 1 from public.rd_plan p join public.grade_exam_registrations g on g.id=p.reg join public.rd_dates d on d.id=p.event_id
 left join public.grade_exam_roster r on r.id=p.student where (p.student=person or p.student=src or r.source_key=src)
 and g.registration_status<>'cancelled' and p.reg<>new.id and (d.starts at time zone 'Asia/Jerusalem')::date=(slot.starts at time zone 'Asia/Jerusalem')::date)
 then raise check_violation using message='INVALID';end if;
 insert into public.rd_plan(reg,event_id,student) values(new.id,slot.id,person) on conflict(reg) do update set student=excluded.student,event_id=excluded.event_id;
 return new;
end$$;
revoke all on function public.rd_enroll_active() from public,anon,authenticated;
create trigger rd_active_only after insert or update of registration_status,full_name,branch,group_name on public.grade_exam_registrations for each row execute function public.rd_enroll_active();
create function public.rd_check_group() returns trigger language plpgsql security definer set search_path='' as $$
declare g public.grade_exam_registrations; d public.rd_dates;
begin
 select * into g from public.grade_exam_registrations where id=new.reg;
 select * into d from public.rd_dates where id=new.event_id;
 if d.cohort is distinct from g.group_name or not exists(
 select from public.grade_exam_roster r join public.rd_active_groups a using(source_key)
 where r.id=new.student and not r.archived and a.branch=g.branch and a.cohort=g.group_name
 and lower(regexp_replace(trim(r.first_name||' '||r.last_name),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(g.full_name),'[[:space:]]+',' ','g')))
 then raise check_violation using message='CARD';end if;
 return new;
end$$;
revoke all on function public.rd_check_group() from public,anon,authenticated;
create trigger rd_verify_plan before insert or update of event_id,student on public.rd_plan for each row execute function public.rd_check_group();
create or replace function public.rd_book(slot uuid,ref text,phone text) returns boolean language sql security definer set search_path='' as $$
 select exists(select from public.rd_plan p join public.grade_exam_registrations g on g.id=p.reg join public.grade_exam_roster r on r.id=p.student join public.rd_active_groups a using(source_key)
 where g.registration_status<>'cancelled' and not r.archived and a.branch=g.branch and a.cohort=g.group_name and p.event_id=slot and g.reference=upper(trim(ref)) and g.contact_phone=regexp_replace(phone,'[^0-9]','','g')) $$;
create function public.rd_assign_cohort() returns trigger language plpgsql set search_path='' as $$
begin
 new.cohort:=case trim(new.audience) when 'מתחילים' then 'beginners' when 'מתקדמים' then 'advanced' when 'נוער' then 'youth' when 'בוגרים' then 'adults' end;
 if new.enabled and new.cohort is null then raise check_violation using message='GROUP';end if;
 if new.enabled and exists(select from public.rd_dates d where d.id<>new.id and d.enabled and d.cohort=new.cohort and d.opens<new.closes and new.opens<d.closes) then raise check_violation using message='OVERLAP';end if;
 return new;
end$$;
revoke all on function public.rd_assign_cohort() from public,anon,authenticated;
create trigger rd_assign_cohort before insert or update on public.rd_dates for each row execute function public.rd_assign_cohort();
create function public.rd_check_result() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.rd_plan where reg=new.registration and student=new.student) then raise check_violation using message='CARD';end if; return new;
end$$;
revoke all on function public.rd_check_result() from public,anon,authenticated;
create trigger rd_result_person before insert or update of student on public.rd_exam_results for each row execute function public.rd_check_result();
create function public.rd_upcoming() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'audience',audience,'starts',starts,'opens',opens,'closes',closes,'venue',venue,'capacity',capacity) order by starts),'[]') from public.rd_dates where enabled and now()<opens $$;
revoke all on function public.rd_upcoming() from public;
grant execute on function public.rd_upcoming() to anon,authenticated;
