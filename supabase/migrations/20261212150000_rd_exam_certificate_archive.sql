create table public.rd_exam_results(
 registration uuid primary key references public.grade_exam_registrations(id),
 student text not null, student_name text not null, belt text not null, exam_day date not null,
 outcome text not null check(outcome in ('passed','failed','absent')), previous_rank text not null,
 changed timestamptz not null default clock_timestamp(), actor uuid not null,
 serial bigint unique, issued timestamptz, issuer uuid, document bytea,
 check ((serial is null and document is null and issued is null) or
 (serial is not null and document is not null and issued is not null and outcome='passed')));
create unique index rd_once_per_belt on public.rd_exam_results(student,belt) where serial is not null;
create table public.rd_exam_log(registration uuid,actor uuid,action text,details jsonb,created timestamptz default now());
create table public.rd_template_key(id boolean primary key check(id), secret text not null);
alter table public.rd_exam_results enable row level security;
alter table public.rd_exam_log enable row level security;
alter table public.rd_template_key enable row level security;
revoke all on public.rd_exam_results,public.rd_exam_log,public.rd_template_key from public,anon,authenticated;
insert into public.rd_template_key values(true,encode(extensions.gen_random_bytes(32),'hex'));
create function public.rd_exams(op text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); g public.grade_exam_registrations; r public.rd_exam_results; s public.grade_exam_roster;
 today date:=(now() at time zone 'Asia/Jerusalem')::date; n bigint; doc bytea; reply jsonb; target text;
begin
 if (auth.jwt()->>'aal') is distinct from 'aal2' or not exists(select from public.profiles where id=uid and role='admin' and approval_status='approved') then raise exception 'Unauthorized' using errcode='42501';end if;
 if op='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'ref',a.reference,'name',a.full_name,'rank',a.current_rank,'season',a.exam_season,'branch',a.branch,'student',b.student,'belt',b.belt,'day',b.exam_day,'result',b.outcome,'version',b.changed,'serial',b.serial,'issued',b.issued,'eligible',a.registration_status='approved' and a.payment_status='verified') order by a.created_at desc) from public.grade_exam_registrations a left join public.rd_exam_results b on b.registration=a.id where a.registration_status='approved' or b.registration is not null),'[]');
 end if;
 perform pg_advisory_xact_lock(42173101);
 select * into strict g from public.grade_exam_registrations where id=(p->>'id')::uuid for update;
 select * into r from public.rd_exam_results where registration=g.id;
 if op='download' and r.serial is not null then
  insert into public.rd_exam_log values(g.id,uid,op,jsonb_build_object('serial',r.serial),now());
  return to_jsonb(encode(r.document,'base64'));
 end if;
 if r.serial is not null or g.registration_status<>'approved' or g.payment_status<>'verified' or r.changed is distinct from (p->>'version')::timestamptz then raise exception 'STALE';end if;
 perform public.sync_grade_roster('', '[]'::jsonb);
 select * into strict s from public.grade_exam_roster where id=case when op='save' then p->>'student' else r.student end and not archived for update;
 if s.id like 'exam-%' and s.id<>'exam-'||g.id then raise exception 'IDENTITY';end if;
 if op='save' then
  if (p->>'day')::date>today or g.full_name !~ '\S+\s+\S+' or coalesce(p->>'belt','') not in ('yellow','orange','green','blue','brown') or s.rank is distinct from p->>'base' then raise exception 'INVALID';end if;
  insert into public.rd_exam_results(registration,student,student_name,belt,exam_day,outcome,previous_rank,actor)
  values(g.id,s.id,g.full_name,p->>'belt',(p->>'day')::date,p->>'result',s.rank,uid)
  on conflict(registration) do update set student=excluded.student,student_name=excluded.student_name,belt=excluded.belt,exam_day=excluded.exam_day,outcome=excluded.outcome,previous_rank=excluded.previous_rank,actor=uid,changed=clock_timestamp()
  returning * into r;
 elsif op in ('prepare','issue') and r.outcome='passed' and r.previous_rank=s.rank and r.student_name=g.full_name then
  target:=jsonb_build_object('yellow','צהובה','orange','כתומה','green','ירוקה','blue','כחולה','brown','חומה')->>r.belt;
  if exists(select 1 from public.rd_exam_results where student=s.id and belt=r.belt and serial is not null) then raise exception 'DUPLICATE';end if;
  select coalesce(max(serial),0)+1 into n from public.rd_exam_results;
  if op='prepare' then
   return jsonb_build_object('serial',n,'day',today,'name',r.student_name,'belt',r.belt,'key',(select secret from public.rd_template_key where id));
  end if;
  doc:=decode(p->>'pdf','base64');
  if n is distinct from (p->>'serial')::bigint or today is distinct from (p->>'date')::date or doc is null or octet_length(doc) not between 10000 and 8000000 or substring(doc from 1 for 5)<>convert_to('%PDF-','UTF8') then raise exception 'STALE';end if;
  reply:=public.sync_grade_roster('',jsonb_build_array(jsonb_build_object('id',s.id,'rank',target,'base',s.rank)));
  if jsonb_array_length(reply->'conflicts')<>0 or not exists(select 1 from public.grade_exam_roster where id=s.id and rank=target and not archived) then raise exception 'CONFLICT';end if;
  update public.rd_exam_results set serial=n,issued=now(),issuer=uid,document=doc where registration=g.id;
 else raise exception 'STALE'; end if;
 insert into public.rd_exam_log values(g.id,uid,op,jsonb_build_object('student',s.id,'belt',r.belt,'result',r.outcome,'day',r.exam_day,'serial',n,'base',s.rank),now());
 return jsonb_build_object('ok',true,'serial',n);
end $$;
revoke all on function public.rd_exams(text,jsonb) from public,anon;
grant execute on function public.rd_exams(text,jsonb) to authenticated;


create function public.rd_lock_registration() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.rd_exam_results where registration=old.id and serial is not null)
 and (new.payment_status,new.registration_status,new.full_name,new.current_rank) is distinct from (old.payment_status,old.registration_status,old.full_name,old.current_rank) then raise exception 'CERTIFICATE_LOCKED';end if;
 return new;
end $$;
revoke all on function public.rd_lock_registration() from public,anon,authenticated;
create trigger rd_lock_registration before update on public.grade_exam_registrations for each row execute function public.rd_lock_registration();
