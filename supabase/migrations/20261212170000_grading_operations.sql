create table public.rd_dates(
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 2 and 90),
 venue text not null check(length(venue) between 2 and 140), audience text not null, examiner text not null,
 starts timestamptz not null, opens timestamptz not null, closes timestamptz not null,
 capacity int not null check(capacity between 1 and 2000), enabled boolean not null default false,
 check(opens<closes and closes<=starts));
create table public.rd_plan(reg uuid primary key references public.grade_exam_registrations,
 event_id uuid references public.rd_dates,student text,belt text,size text,coach boolean default false,
 delivered timestamptz, check(belt in ('yellow','orange','green','blue','brown')),check(length(size)<=16));
create table public.rd_stock(belt text check(belt in ('yellow','orange','green','blue','brown')),size text check(length(size) between 1 and 16),qty int not null check(qty between 0 and 50000), primary key(belt,size));
create table public.rd_rules(singleton boolean primary key default true check(singleton),days int check(days between 1 and 3650),minimum int check(minimum between 0 and 5000),pct int check(pct between 0 and 100),tenure int check(tenure between 0 and 120));
create table public.rd_local_days(source text,day date,present boolean not null,primary key(source,day));
alter table public.rd_exam_results add column proof uuid not null default gen_random_uuid() unique;
do $$declare t text;begin foreach t in array array['rd_dates','rd_plan','rd_stock','rd_rules','rd_local_days'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
end loop;end$$;
create function public.rd_days(person text) returns table(day date,present boolean) language sql stable security definer set search_path='' as $$
select d,bool_or(ok) from (
 select a.training_date d,a.status='present' ok from public.attendance a where a.child_id::text=person and a.status in ('present','absent')
 union all select t.training_date,a.status='present' from public.academy_attendance a join public.academy_sessions t on t.id=a.session_id where a.child_id::text=person and t.status='completed' and a.status in ('present','absent')
 union all select a.day,a.present from public.rd_local_days a join public.grade_exam_roster s on s.source_key=a.source where s.id=person
) z group by d having bool_and(ok)=bool_or(ok) $$;
revoke all on function public.rd_days(text) from public,anon,authenticated;
create function public.rd_import_days(secret text,marks jsonb) returns int language plpgsql security definer set search_path='' as $$
declare n int;
begin
 if length(coalesce(secret,''))<32 or jsonb_array_length(marks) not between 1 and 100000 then raise exception 'invalid';end if;
 perform public.sync_grade_roster(secret,'[]');
 if not exists(select from jsonb_to_recordset(marks) as x(source text,day date,present boolean) join public.grade_exam_roster r on r.source_key=x.source) then raise exception 'unknown'; end if;
 delete from public.rd_local_days;
 insert into public.rd_local_days select x.source,x.day,bool_or(x.present) from jsonb_to_recordset(marks) as x(source text,day date,present boolean)
 where x.source ~ '^[0-9a-f]{64}$' and x.day<=current_date group by x.source,x.day having bool_and(x.present)=bool_or(x.present);
 get diagnostics n=row_count;return n;end$$;
revoke all on function public.rd_import_days(text,jsonb) from public,authenticated;
grant execute on function public.rd_import_days(text,jsonb) to anon;
create function public.rd_verify(token uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('serial',serial,'day',(issued at time zone 'Asia/Jerusalem')::date,'belt',belt) from public.rd_exam_results where proof=token and serial is not null $$;
revoke all on function public.rd_verify(uuid) from public;
grant execute on function public.rd_verify(uuid) to anon,authenticated;
create function public.rd_passport(kid uuid,num bigint default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.children;
begin
 select * into strict c from public.children where id=kid and parent_id=auth.uid() and active and exists(select from public.profiles where id=auth.uid() and role='parent' and approval_status='approved');
 if num is not null then return (select to_jsonb(encode(document,'base64')) from public.rd_exam_results where student=kid::text and serial=num);end if;
 return jsonb_build_object('days',(select count(*) from public.rd_days(kid::text) where present),'history',coalesce((select jsonb_agg(jsonb_build_object('belt',belt,'day',exam_day,'result',outcome,'serial',serial) order by exam_day desc) from public.rd_exam_results where student=kid::text),'[]'));
end$$;
revoke all on function public.rd_passport(uuid,bigint) from public,anon;
grant execute on function public.rd_passport(uuid,bigint) to authenticated;
create function public.rd_schedule() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'title',title,'venue',venue,'audience',audience,'starts',starts,'closes',closes,'left',capacity-(select count(*) from public.rd_plan p join public.grade_exam_registrations g on g.id=p.reg where p.event_id=d.id and g.registration_status<>'cancelled')) order by starts),'[]') from public.rd_dates d where enabled and now()>=opens and now()<closes $$;
revoke all on function public.rd_schedule() from public;
grant execute on function public.rd_schedule() to anon,authenticated;
create function public.rd_book(slot uuid,ref text,phone text) returns boolean language plpgsql security definer set search_path='' as $$
declare i uuid; d public.rd_dates;
begin
 select id into i from public.grade_exam_registrations where reference=upper(trim(ref)) and contact_phone=regexp_replace(phone,'[^0-9]','','g') and registration_status<>'cancelled' for update;
 if i is null or exists(select from public.rd_exam_results where registration=i) then return false;end if;
 if exists(select from public.rd_plan where reg=i and event_id=slot) then return true;end if;
 select * into d from public.rd_dates where id=slot and enabled and now()>=opens and now()<closes for update;
 if not found or d.capacity<=(select count(*) from public.rd_plan p join public.grade_exam_registrations g on g.id=p.reg where p.event_id=slot and g.registration_status<>'cancelled') then return false;end if;
 insert into public.rd_plan(reg,event_id) values(i,slot) on conflict(reg) do update set event_id=excluded.event_id where rd_plan.event_id is null;
 return found;
end$$;
revoke all on function public.rd_book(uuid,text,text) from public;
grant execute on function public.rd_book(uuid,text,text) to anon,authenticated;
create function public.rd_manager(op text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare i uuid:=(p->>'id')::uuid; slot uuid:=(p->>'slot')::uuid; d public.rd_dates; plan public.rd_plan; who uuid:=auth.uid(); today date:=(now() at time zone 'Asia/Jerusalem')::date; q public.rd_rules; delta int; n int;
begin
 if (auth.jwt()->>'aal') is distinct from 'aal2' or not exists(select from public.profiles where id=who and role='admin' and approval_status='approved') then raise exception 'Unauthorized' using errcode='42501';end if;
 if op='prepare' then return public.rd_exams('prepare',p)||jsonb_build_object('proof',(select proof from public.rd_exam_results where registration=i));end if;
 if op='board' then
 select * into q from public.rd_rules;
 return jsonb_build_object('rules',to_jsonb(q),
 'dates',coalesce((select jsonb_agg(t order by t.starts desc) from public.rd_dates t),'[]'),
 'stock',coalesce((select jsonb_agg(t order by t.belt,t.size) from public.rd_stock t),'[]'),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',trim(s.first_name||' '||s.last_name),'rank',s.rank,'next',c.next_rank,'branch',s.branch,'membership',case when c.id is null then null else (select bool_or(m.status='active' and m.starts_on<=today and coalesce(m.ends_on,today)>=today) from public.academy_memberships m where m.child_id=c.id) end,'last', (select max(exam_day) from public.rd_exam_results where student=s.id and serial is not null and case belt when 'yellow' then 'צהובה' when 'orange' then 'כתומה' when 'green' then 'ירוקה' when 'blue' then 'כחולה' else 'חומה' end=s.rank),'att',a.att,'total',a.total) order by s.first_name) from public.grade_exam_roster s left join public.children c on c.id::text=s.id
 cross join lateral (select count(*) total,count(*) filter(where present) att from public.rd_days(s.id) where day between today-coalesce(q.days,365)+1 and today) a where not s.archived),'[]'),
 'entries',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.full_name,'ref',g.reference,'branch',g.branch,'group',g.group_name,'rank',g.current_rank,'paid',g.payment_status='verified','fee',g.amount_agorot,'approved',g.registration_status='approved','event',b.event_id,'student',coalesce(r.student,b.student),'belt',coalesce(r.belt,b.belt),'size',b.size,'coach',b.coach,'issued',r.serial,'result',r.outcome,'delivered',b.delivered) order by g.created_at desc)
 from public.grade_exam_registrations g left join public.rd_plan b on b.reg=g.id left join public.rd_exam_results r on r.registration=g.id where g.registration_status<>'cancelled'),'[]'));
 end if;
 perform pg_advisory_xact_lock(42173101);
 if op='rules' then
 insert into public.rd_rules values(true,(p->>'days')::int,(p->>'minimum')::int,(p->>'pct')::int,(p->>'tenure')::int)
 on conflict(singleton) do update set days=excluded.days,minimum=excluded.minimum,pct=excluded.pct,tenure=excluded.tenure;
 elsif op='event' then
 if slot is not null then
 select * into strict d from public.rd_dates where id=slot for update;
 if (p->>'capacity')::int<(select count(*) from public.rd_plan b join public.grade_exam_registrations g on g.id=b.reg where event_id=slot and g.registration_status<>'cancelled') then raise exception 'FULL';end if;
 end if;
 insert into public.rd_dates values(coalesce(slot,gen_random_uuid()),trim(p->>'title'),trim(p->>'venue'),p->>'audience',p->>'examiner',(p->>'starts')::timestamp at time zone 'Asia/Jerusalem',(p->>'opens')::timestamp at time zone 'Asia/Jerusalem',(p->>'closes')::timestamp at time zone 'Asia/Jerusalem',(p->>'capacity')::int,(p->>'enabled')::boolean)
 on conflict(id) do update set title=excluded.title,venue=excluded.venue,audience=excluded.audience,examiner=excluded.examiner,starts=excluded.starts,opens=excluded.opens,closes=excluded.closes,capacity=excluded.capacity,enabled=excluded.enabled returning id into slot;
 elsif op='stock' then
 delta:=(p->>'delta')::int;
 insert into public.rd_stock values(p->>'belt',trim(p->>'size'),0) on conflict do nothing;
 update public.rd_stock set qty=qty+delta where belt=p->>'belt' and size=trim(p->>'size');
 elsif op='plan' then
 perform 1 from public.grade_exam_registrations where id=i and registration_status<>'cancelled' for update;
 if not found or exists(select from public.rd_plan where reg=i and delivered is not null) then raise exception 'LOCKED';end if;
 if p->>'student' is not null and not exists(select from public.grade_exam_roster where id=p->>'student' and not archived and (id not like 'exam-%' or id='exam-'||i)) then raise exception 'CARD';end if;
 if slot is not null then
 select * into strict d from public.rd_dates where id=slot for update;
 if d.capacity<=(select count(*) from public.rd_plan b join public.grade_exam_registrations g on g.id=b.reg where event_id=slot and b.reg<>i and g.registration_status<>'cancelled') then raise exception 'FULL';end if;
 end if;
 insert into public.rd_plan(reg,event_id,student,belt,size,coach) values(i,slot,p->>'student',p->>'belt',nullif(trim(p->>'size'),''),(p->>'coach')::boolean)
 on conflict(reg) do update set event_id=excluded.event_id,student=excluded.student,belt=excluded.belt,size=excluded.size,coach=excluded.coach;
 elsif op='deliver' then
 select * into strict plan from public.rd_plan where reg=i and delivered is null for update;
 update public.rd_stock set qty=qty-1 where belt=(select belt from public.rd_exam_results where registration=i and serial is not null) and size=plan.size and qty>0;
 if not found then raise exception 'STOCK';end if;
 update public.rd_plan set delivered=now() where reg=i;
 else raise exception 'INVALID';end if;
 insert into public.rd_exam_log values(i,who,op,p||jsonb_build_object('slot',slot),now());
 return jsonb_build_object('ok',true,'slot',slot);
end$$;
revoke all on function public.rd_manager(text,jsonb) from public,anon;
grant execute on function public.rd_manager(text,jsonb) to authenticated;
create index rd_days_by_date on public.rd_local_days(day);
create index rd_plans_by_event on public.rd_plan(event_id);
create index rd_result_by_person on public.rd_exam_results(student,exam_day);
