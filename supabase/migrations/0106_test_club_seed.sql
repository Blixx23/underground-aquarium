-- Test club with test posts, for trying the new club page before anything goes public.
-- Run AFTER 0105_club_pages_phase1.sql. Safe to run again: it resets the test posts.
--  - Club: "Test Aquarium Club" at /c/test-aquarium-club. Not public, marked as a test
--    club, and switched to the new page (beta).
--  - You (the first admin account made on the site) are its owner.
--  - 8 posts: 1 pinned, 1 members only, 1 waiting for approval, 2 with photos,
--    plus a few comments and likes.
-- No real member's data is touched. To remove it all later, run 0106b_test_club_remove.sql.

do $seed$
declare
  v_owner uuid;
  v_club uuid;
  p1 uuid; p2 uuid; p3 uuid; p4 uuid; p5 uuid;
begin
  -- The first admin account made on the site (you).
  select p.id into v_owner
    from public.profiles p join auth.users u on u.id = p.id
    where p.is_admin = true
    order by u.created_at
    limit 1;
  if v_owner is null then
    raise exception 'No admin account found. Nothing was changed.';
  end if;

  -- The club.
  select id into v_club from public.clubs where slug = 'test-aquarium-club';
  if v_club is null then
    insert into public.clubs (name, slug, description, city, state, is_public, features, created_by)
    values (
      'Test Aquarium Club',
      'test-aquarium-club',
      'A pretend club for testing the new club pages. Not a real club.',
      'Roseville',
      'CA',
      false,
      '{"beta": true, "test": true, "post_approval": false}'::jsonb,
      v_owner
    )
    returning id into v_club;
  else
    update public.clubs
      set is_public = false,
          features = coalesce(features, '{}'::jsonb) || '{"beta": true, "test": true}'::jsonb
      where id = v_club;
  end if;

  -- You as owner.
  if not exists (select 1 from public.club_members where club_id = v_club and user_id = v_owner) then
    insert into public.club_members (club_id, user_id, role, tier, status)
    values (v_club, v_owner, 'owner', 'individual', 'active');
  end if;

  -- Fresh test posts every run.
  delete from public.club_posts where club_id = v_club;

  insert into public.club_posts (club_id, author_id, body, pinned_at, created_at)
  values (v_club, v_owner,
    'Welcome to the Test Aquarium Club! This is our home page now. Meetings are the second Thursday of every month at 7 pm. New folks are always welcome, just show up.',
    now() - interval '6 days', now() - interval '6 days')
  returning id into p1;

  insert into public.club_posts (club_id, author_id, body, photos, created_at)
  values (v_club, v_owner,
    'Big thanks to everyone who came out Thursday. Our speaker covered planted tanks for beginners and we had 31 people in the room. Here are a few shots from the night.',
    '["/tank-builder/aquascape.webp", "/course-media/live-plants-for-beginners/00-course-cover.png"]'::jsonb,
    now() - interval '4 days')
  returning id into p2;

  insert into public.club_posts (club_id, author_id, body, created_at)
  values (v_club, v_owner,
    'Spring auction is set for March 14. Seller sign-ups open February 1. Bag your fish the night before and label every bag with your seller code.',
    now() - interval '3 days')
  returning id into p3;

  insert into public.club_posts (club_id, author_id, body, visibility, created_at)
  values (v_club, v_owner,
    'Members only: the group buy for Repashy and bulk sponge filters closes Sunday. Reply here with what you want and how many.',
    'members', now() - interval '2 days')
  returning id into p4;

  insert into public.club_posts (club_id, author_id, body, photos, created_at)
  values (v_club, v_owner,
    'My Bristlenose pair spawned again. About 40 fry in the cave. I''ll bring some to the next meeting for anyone who wants them.',
    '["/course-media/choosing-your-first-fish/00-course-cover.png"]'::jsonb,
    now() - interval '30 hours')
  returning id into p5;

  insert into public.club_posts (club_id, author_id, body, created_at)
  values (v_club, v_owner,
    'Reminder: dues for the new year are open. Same price as last year.',
    now() - interval '20 hours');

  insert into public.club_posts (club_id, author_id, body, created_at)
  values (v_club, v_owner,
    'Does anyone have a spare 20 long they want to sell? Looking for a quarantine tank.',
    now() - interval '5 hours');

  -- Waiting for an officer, to test the approval list.
  insert into public.club_posts (club_id, author_id, body, status, created_at)
  values (v_club, v_owner,
    'Test post waiting for approval. Officers should see this in Club HQ, nobody else should.',
    'pending', now() - interval '1 hour');

  -- Comments and likes (counts update on their own).
  insert into public.club_post_comments (post_id, club_id, author_id, body, created_at) values
    (p2, v_club, v_owner, 'The pothos-in-the-filter trick was my favorite part.', now() - interval '3 days'),
    (p3, v_club, v_owner, 'Can we do a pickup table for out-of-town buyers again?', now() - interval '2 days'),
    (p5, v_club, v_owner, 'Save me five!', now() - interval '20 hours');

  insert into public.club_post_likes (post_id, user_id) values
    (p1, v_owner), (p2, v_owner), (p5, v_owner)
  on conflict do nothing;
end $seed$;

-- Shows what was made. Check that "owner" is your account.
select c.name as club, c.slug, pr.username as owner,
  (select count(*) from public.club_posts where club_id = c.id) as posts,
  (select count(*) from public.club_post_comments where club_id = c.id) as comments
from public.clubs c
join public.club_members m on m.club_id = c.id and m.role = 'owner'
left join public.profiles pr on pr.id = m.user_id
where c.slug = 'test-aquarium-club';
