-- "Tanks with this fish" on species pages has been empty: this function still
-- read public.tank_likes, which no longer exists (tanks use up/down votes in
-- tank_votes now). Every species page view logged a database error.
-- Same inputs and outputs as before; like_count is now the tank's upvotes.
create or replace function public.public_tanks_for_species(p_slug text, p_limit integer default 12)
returns table(id uuid, name text, gallons numeric, images jsonb, user_id uuid, username text, like_count bigint)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select t.id, t.name, t.gallons::numeric, to_jsonb(t.images) as images, t.user_id, p.username,
         count(v.tank_id) filter (where v.value = 1) as like_count
  from public.tanks t
  left join public.tank_votes v on v.tank_id = t.id
  left join public.profiles p on p.id = t.user_id
  where t.is_public = true
    and to_jsonb(t.items) @> jsonb_build_array(jsonb_build_object('slug', p_slug))
  group by t.id, p.username
  order by count(v.tank_id) filter (where v.value = 1) desc, t.updated_at desc
  limit p_limit;
$function$;
