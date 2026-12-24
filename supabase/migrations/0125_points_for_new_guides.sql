-- 0125: puts the four new breeding guides on the Society's points list and links each guide to its entry.
-- Safe to run more than once. Points can be changed later on the Society's points list page.
do $$
declare
  v_club uuid;
  v_award uuid;
  r record;
begin
  -- The Society: the club whose points list the breeding guides already use.
  select a.club_id into v_club
    from public.breeding_guides g join public.club_award_species a on a.id = g.award_species_id
    group by a.club_id order by count(*) desc limit 1;
  if v_club is null then
    raise exception 'Could not find the Society points list. Nothing was changed.';
  end if;

  for r in
    select * from (values
      ('axolotl', 'Oddballs', 10,
       'Good photos for your spawn log: the eggs on plants or decor, the larvae once they are eating, and young with all four legs. Raise only as many as you have homes for.'),
      ('candy-cane-tetra', 'Characins', 15,
       'Good photos for your spawn log: the breeding tank and pair, the free-swimming fry, and the young once they show adult shape and color.'),
      ('starlight-bristlenose-pleco', 'Catfish', 15,
       'Good photos for your spawn log: the male in the cave with the eggs, the new fry with yolk sacs, and the young out grazing.'),
      ('vampire-crab', 'Invertebrates', 15,
       'Good photos for your spawn log: the female carrying eggs (through the glass, so she is not handled), the new baby crabs, and the young a month or two later.')
    ) v(slug, category, points, tip)
  loop
    select id into v_award from public.club_award_species
      where club_id = v_club and species_slug = r.slug limit 1;
    if v_award is null then
      insert into public.club_award_species (club_id, program, common_name, scientific_name, category, points, is_active, species_slug)
      select v_club, 'bap', s.common_name, s.scientific_name, r.category, r.points, true, s.slug
        from public.species s where s.slug = r.slug
      returning id into v_award;
    end if;
    update public.breeding_guides
      set award_species_id = v_award, society_tip = coalesce(society_tip, r.tip), updated_at = now()
      where species_slug = r.slug and v_award is not null and award_species_id is distinct from v_award;
  end loop;
end $$;

-- Check: 4 rows, each with linked = true.
select a.common_name, a.category, a.points, (g.award_species_id = a.id) as linked
from public.club_award_species a join public.breeding_guides g on g.species_slug = a.species_slug
where a.species_slug in ('axolotl', 'candy-cane-tetra', 'starlight-bristlenose-pleco', 'vampire-crab')
order by a.points, a.common_name;
