alter table public.rd_dates drop constraint rd_complete_or_draft,
add constraint rd_complete_or_draft check (
 (not enabled and draft_day is not null and (starts is null or (starts at time zone 'Asia/Jerusalem')::date=draft_day))
 or (starts is not null and venue is not null and audience is not null and examiner is not null and opens is not null and closes is not null and capacity is not null));
create function public.rd_clear_draft_day() returns trigger language plpgsql set search_path='' as $$
begin
 if new.starts is not null and new.venue is not null and new.capacity is not null and new.opens is not null and new.closes is not null and new.audience is not null and new.examiner is not null then new.draft_day:=null;end if;
 return new;
end $$;
revoke all on function public.rd_clear_draft_day() from public,anon,authenticated;
create trigger rd_clear_draft_day before insert or update on public.rd_dates for each row execute function public.rd_clear_draft_day();
