-- Teen Lounge: a private forum section for members under 18 (and admins, to
-- moderate). Same pattern as the Shop Owners Lounge: the category is not
-- public, and forum_category_open decides who can read and post in it.
-- Adults (who aren't admins) can't see it at all.

alter table public.forum_categories add column if not exists teens_only boolean not null default false;

create or replace function public.is_teen_or_admin() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and (
    public.is_teen(auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  );
$$;

-- Same as before, plus: a teens-only category is open to teens and admins.
create or replace function public.forum_category_open(p_category uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce(
    (select (not c.owners_only or public.is_shop_owner_or_admin())
        and (not c.teens_only or public.is_teen_or_admin())
     from public.forum_categories c where c.id = p_category),
    true);
$$;

drop policy if exists forum_categories_read on public.forum_categories;
create policy forum_categories_read on public.forum_categories for select
  using (
    is_public
    or (owners_only and public.is_shop_owner_or_admin())
    or (teens_only and public.is_teen_or_admin())
  );

insert into public.forum_categories (slug, name, description, is_public, teens_only)
values ('teens', 'Teen Lounge', 'For members under 18: your tanks, questions and fish talk.', false, true)
on conflict (slug) do nothing;
