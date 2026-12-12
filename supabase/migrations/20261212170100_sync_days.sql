create or replace function public.rd_import_days(secret text,marks jsonb) returns int language plpgsql security definer set search_path='' as $$
declare n int;
begin
 if length(coalesce(secret,''))<32 or jsonb_array_length(marks) not between 1 and 100000 then raise exception 'invalid';end if;
 perform public.sync_grade_roster(secret,'[]');
 if not exists(select from jsonb_to_recordset(marks) as x(source text,day date,present boolean) join public.grade_exam_roster r on r.source_key=x.source) then raise exception 'unknown'; end if;
 delete from public.rd_local_days where source is not null;
 insert into public.rd_local_days select x.source,x.day,bool_or(x.present) from jsonb_to_recordset(marks) as x(source text,day date,present boolean)
 where x.source ~ '^[0-9a-f]{64}$' and x.day<=current_date group by x.source,x.day having bool_and(x.present)=bool_or(x.present);
 get diagnostics n=row_count;return n;end$$;

