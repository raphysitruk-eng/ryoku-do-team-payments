alter table public.rd_dates add column draft_day date,
 alter column venue drop not null, alter column audience drop not null,
 alter column examiner drop not null, alter column starts drop not null,
 alter column opens drop not null,alter column closes drop not null,alter column capacity drop not null,
 add constraint rd_complete_or_draft check (
 (starts is null and draft_day is not null and not enabled and opens is null and closes is null)
 or (starts is not null and venue is not null and audience is not null and examiner is not null and opens is not null and closes is not null and capacity is not null));
