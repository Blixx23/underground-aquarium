-- Every member follows, and is followed by, the official Underground Aquarium
-- account, and nobody can block it. Mirrors follow_founder. Applied in the SQL editor 2026-11-30.
insert into public.site_settings (key, value)
select 'official_user_id', 'da51057d-1b2f-429f-8c2c-defd42410c14'
where not exists (select 1 from public.site_settings where key = 'official_user_id');

create or replace function public.follow_official(p_user uuid)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_off uuid;
begin
  select value::uuid into v_off from public.site_settings where key = 'official_user_id';
  if v_off is null or p_user is null or p_user = v_off then return; end if;
  if public.is_blocked_pair(v_off, p_user) then return; end if;
  insert into public.follows (follower_id, following_id, created_at)
    select p_user, v_off, now() where not exists (select 1 from public.follows where follower_id = p_user and following_id = v_off);
  insert into public.follows (follower_id, following_id, created_at)
    select v_off, p_user, now() where not exists (select 1 from public.follows where follower_id = v_off and following_id = p_user);
end; $fn$;

create or replace function public.profiles_follow_official()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  begin
    perform public.follow_official(new.id);
  exception when others then
    raise warning 'follow_official failed for %: %', new.id, sqlerrm;
  end;
  return new;
end; $fn$;

drop trigger if exists profiles_follow_official on public.profiles;
create trigger profiles_follow_official after insert on public.profiles
  for each row execute function public.profiles_follow_official();

-- Backfill existing members.
select public.follow_official(p.id) from public.profiles p join auth.users u on u.id = p.id;

-- Nobody can block the official account.
create or replace function public.no_block_official()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  if new.blocked_id = (select value::uuid from public.site_settings where key = 'official_user_id') then
    raise exception 'You can''t block the Underground Aquarium account.';
  end if;
  return new;
end; $fn$;

create or replace trigger user_blocks_no_official before insert on public.user_blocks
  for each row execute function public.no_block_official();
