-- 0123: member reviews go through the same word filter as posts. Safe to run more than once.
-- Needs 0122 first.
--
-- Copies the way mask_member_text is already attached to another table (shop reviews if they
-- have it), then tries it on a pretend review that is never saved. If the filter doesn't fit
-- this table it is taken off again, so it can't stop members leaving reviews.

do $$
declare
  v_def text;
  v_from text;
  v_user uuid;
  v_out text;
begin
  drop trigger if exists deal_reviews_mask on public.deal_reviews;

  select pg_get_triggerdef(t.oid), c.relname into v_def, v_from
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_proc p on p.oid = t.tgfoid
  where p.proname = 'mask_member_text' and not t.tgisinternal and c.relnamespace = 'public'::regnamespace
    and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'body' and not a.attisdropped)
  order by (c.relname = 'store_reviews') desc, (c.relname = 'listing_messages') desc, (c.relname = 'forum_posts') desc, c.relname
  limit 1;

  if v_def is null then
    perform set_config('ua.filter', 'NOT CONNECTED: no table with a body column uses mask_member_text', false);
    return;
  end if;

  begin
    v_def := regexp_replace(v_def, '^CREATE TRIGGER \S+', 'CREATE TRIGGER deal_reviews_mask');
    v_def := regexp_replace(v_def, ' ON \S+ ', ' ON public.deal_reviews ');
    execute v_def;
    select id into v_user from auth.users limit 1;
    begin
      insert into public.deal_reviews (subject_id, reviewer_role, rating, body)
        values (v_user, 'buyer', 5, 'filter test slut') returning body into v_out;
      -- Undo the pretend review, keeping only what the filter did to it.
      raise exception 'ua_undo';
    exception when raise_exception then
      if sqlerrm <> 'ua_undo' then raise; end if;
    end;
    if v_out is null or v_out like '%slut%' then
      raise exception 'the test word was not starred out';
    end if;
    perform set_config('ua.filter', 'CONNECTED (copied from ' || v_from || ')', false);
  exception when others then
    -- Everything in this block, the new trigger included, is rolled back by getting here.
    perform set_config('ua.filter', 'NOT CONNECTED: ' || sqlerrm, false);
  end;
end $$;

-- Check: should start with CONNECTED. test_reviews_left should be 0.
select
  current_setting('ua.filter', true) as word_filter,
  (select count(*) from public.deal_reviews where body like 'filter test%') as test_reviews_left;
