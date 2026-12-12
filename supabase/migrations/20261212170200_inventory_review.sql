create or replace function public.rd_manager(op text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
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
 update public.rd_stock set qty=qty+delta where belt=p->>'belt' and size=trim(p->>'size') and (not (p?'expected') or qty=(p->>'expected')::int);
 if not found then raise exception 'STALE';end if;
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

