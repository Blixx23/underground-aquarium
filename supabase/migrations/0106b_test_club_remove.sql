-- Removes the Test Aquarium Club and everything in it (posts, comments, likes, its
-- member row). Only touches the club with slug 'test-aquarium-club'. Run only when
-- testing is done.
delete from public.club_members
  where club_id = (select id from public.clubs where slug = 'test-aquarium-club');
delete from public.clubs where slug = 'test-aquarium-club';

select count(*) as test_clubs_left from public.clubs where slug = 'test-aquarium-club';
