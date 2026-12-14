-- Repeating club meetings. Safe to run more than once.
-- When an officer makes a meeting that repeats every month (for example the 2nd Thursday),
-- each meeting is still its own event, so RSVPs, edits and reminders work like any other
-- event. series_id ties them together so the club can delete the rest of a series at once.
-- Nothing else about events changes, and existing events are untouched (series_id stays empty).
alter table public.events add column if not exists series_id uuid;
create index if not exists events_series_idx on public.events (series_id) where series_id is not null;

-- Done. Shows the new column.
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'events' and column_name = 'series_id';
