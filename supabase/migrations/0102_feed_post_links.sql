-- Feed posts can carry one link, attached on its own (not pasted in the text),
-- with its preview (title, description, picture, site) saved at post time.

alter table public.feed_posts add column if not exists link jsonb;

drop function if exists public.create_feed_post(text, text[]);

create or replace function public.create_feed_post(p_body text, p_images text[], p_link jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare
  v_user uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_images text[] := coalesce(p_images, '{}');
  v_img text;
  v_id uuid;
  v_link jsonb := null;
  v_url text := btrim(coalesce(p_link->>'url', ''));
  v_pic text := btrim(coalesce(p_link->>'image', ''));
begin
  if v_user is null then raise exception 'Sign in to post.'; end if;
  if not public.feed_can_act(v_user) then raise exception 'Your account can''t post right now.'; end if;
  if char_length(v_body) > 2000 then raise exception 'Posts are limited to 2,000 characters.'; end if;
  if cardinality(v_images) > 4 then raise exception 'Up to 4 photos per post.'; end if;
  if v_url <> '' then
    if v_url !~* '^https?://[^\s/]+\.[^\s]+$' or char_length(v_url) > 2000 then
      raise exception 'That link doesn''t look right.';
    end if;
    v_link := jsonb_build_object(
      'url', v_url,
      'title', nullif(left(btrim(coalesce(p_link->>'title', '')), 200), ''),
      'description', nullif(left(btrim(coalesce(p_link->>'description', '')), 300), ''),
      'image', case when v_pic ~* '^https://' and char_length(v_pic) <= 2000 then v_pic end,
      'site', nullif(left(btrim(coalesce(p_link->>'site', '')), 80), '')
    );
  end if;
  if v_body = '' and cardinality(v_images) = 0 and v_link is null then
    raise exception 'Write something, add a photo or a link.';
  end if;
  -- Photos must be ones this person uploaded to the feed bucket.
  foreach v_img in array v_images loop
    if position('/storage/v1/object/public/feed-photos/' || v_user::text || '/' in v_img) = 0 then
      raise exception 'That photo didn''t come from your uploads.';
    end if;
  end loop;
  if (select count(*) from public.feed_posts where user_id = v_user and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That''s a lot of posts in an hour. Take a breather and try again soon.';
  end if;
  insert into public.feed_posts (user_id, body, images, link) values (v_user, v_body, v_images, v_link)
  returning id into v_id;
  return v_id;
end; $fn$;

grant execute on function public.create_feed_post(text, text[], jsonb) to authenticated;

-- get_feed: include the link in a post's meta.
do $do$
declare d text;
begin
  select pg_get_functiondef('public.get_feed'::regproc) into d;
  if position('''link'', p.link' in d) = 0 then
    d := replace(d, $r$jsonb_build_object('edited', p.edited_at is not null)$r$,
                    $r$jsonb_build_object('edited', p.edited_at is not null, 'link', p.link)$r$);
    if position('''link'', p.link' in d) = 0 then raise exception 'get_feed text not found'; end if;
    execute d;
  end if;
end $do$;
