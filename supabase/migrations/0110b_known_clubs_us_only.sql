-- Known clubs: US only. Removes the 41 clubs outside the US (Canada, UK, Australia, Bermuda)
-- that 0110 loaded. Only touches known_clubs rows from our own list, none of them claimed.
delete from public.known_clubs where country <> 'US' and claimed_club_id is null;

-- Done. Should show one row: US, 340 clubs, 268 public pages.
select country, count(*) as clubs, count(*) filter (where listed) as public_pages
from public.known_clubs
group by country;
