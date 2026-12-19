-- 0120: keep the pretend test club's events off the public Events page, search and Google.
-- Data only, no structure changes. Safe to run more than once. Real clubs aren't touched.

update public.events e set show_in_directory = false
from public.clubs c
where c.id = e.host_club_id
  and c.features ->> 'test' = 'true'
  and e.show_in_directory is distinct from false;

-- Check: still_public should be 0.
select count(*) filter (where e.show_in_directory is distinct from false) as still_public,
       count(*) as test_club_events
from public.events e
join public.clubs c on c.id = e.host_club_id
where c.features ->> 'test' = 'true';
