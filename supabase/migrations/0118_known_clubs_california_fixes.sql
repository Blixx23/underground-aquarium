-- 0118: corrections to our California club list, found while checking clubs against their own pages.
-- Data only, no structure changes. Safe to run more than once.

-- COAST was listed twice: "Coast Fish Club" is California's Organization of Aquatic Show Tropicals.
update public.known_clubs set hidden = true
where slug = 'coast-fish-club' and claimed_club_id is null;

-- COAST now meets in Fountain Valley, not Costa Mesa.
update public.known_clubs set city = 'Fountain Valley'
where slug = 'californias-organization-of-aquatic-show-tropicals' and claimed_club_id is null;

-- Pacific Coast Cichlid Association meets in San Jose ("Bay Area" put its pin in San Francisco).
update public.known_clubs set city = 'San Jose'
where slug = 'pacific-coast-cichlid-association' and claimed_club_id is null;

-- The club calls itself Killifish Club, and it moves around the Los Angeles side of Southern
-- California, not San Diego. The page address stays the same.
update public.known_clubs set name = 'Southern California Killifish Club', city = 'Los Angeles area'
where slug = 'southern-california-killi-club' and claimed_club_id is null;

-- Check: 4 rows. Only coast-fish-club should say hidden = true.
select slug, name, city, hidden from public.known_clubs
where slug in ('coast-fish-club', 'californias-organization-of-aquatic-show-tropicals',
               'pacific-coast-cichlid-association', 'southern-california-killi-club')
order by slug;
