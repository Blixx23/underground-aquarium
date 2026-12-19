-- 0119: more corrections to the club list, found while checking clubs against their own pages.
-- Data only, no structure changes. Safe to run more than once.

-- Listed twice: "South Western" and "Southwestern" Michigan Aquarium Society are the same Kalamazoo club.
update public.known_clubs set hidden = true
where slug = 'south-western-michigan-aquarium-society' and claimed_club_id is null;

-- Towns where these clubs really meet, so their pins land in the right place.
update public.known_clubs set city = 'Queens'
where slug = 'greater-city-aquarium-society' and claimed_club_id is null;
update public.known_clubs set city = 'Middleburg Heights (Cleveland area)'
where slug = 'ohio-cichlid-association' and claimed_club_id is null;
update public.known_clubs set city = 'Tallmadge (Akron area)'
where slug = 'greater-akron-aquarium-society' and claimed_club_id is null;
update public.known_clubs set city = 'Fraser (Detroit area)'
where slug = 'motor-city-aquarium-society' and claimed_club_id is null;

-- Check: 5 rows. Only south-western-michigan-aquarium-society should say hidden = true.
select slug, name, city, hidden from public.known_clubs
where slug in ('south-western-michigan-aquarium-society', 'greater-city-aquarium-society',
               'ohio-cichlid-association', 'greater-akron-aquarium-society', 'motor-city-aquarium-society')
order by slug;
