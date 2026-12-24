-- 0127: the notice a member gets when their species photo isn't used now opens with a thank you
-- and invites them to send a new one. Only the wording changes. Safe to run more than once.
do $do$
declare
  v_def text := pg_get_functiondef('public.review_species_photo(uuid, text, boolean, uuid, text)'::regprocedure);
  v_old text := $x$'We didn''t use this one: ' || v_note || ' You''re welcome to try another.'$x$;
  v_new text := $x$'Thank you for sending in your ' || v_name || ' photo! We couldn''t use this one. ' || v_note || ' Tap here to send a new one.'$x$;
begin
  if position(v_new in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then
    raise exception 'The old wording was not found. Nothing was changed.';
  end if;
  execute replace(v_def, v_old, v_new);
end $do$;

-- Check: both should be true.
select
  position('Thank you for sending in your' in pg_get_functiondef('public.review_species_photo(uuid, text, boolean, uuid, text)'::regprocedure)) > 0 as new_wording,
  not has_function_privilege('anon', 'public.review_species_photo(uuid, text, boolean, uuid, text)', 'execute') as still_locked;
