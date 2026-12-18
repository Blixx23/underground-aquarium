# Underground Aquarium: rules for Claude working in this repo

This is undergroundaquarium.com, a live aquarium hobby community with real members. Chris Lewis owns it.

## Stack
- Next.js 16 App Router (`src/`), React 18, TypeScript, Tailwind v3.
- Supabase (Postgres, auth, storage). Server code uses `supabaseAdmin` from `@/lib/supabase/admin`; pages use
  `createClient` from `@/lib/supabase/server`.
- Deployed on Vercel from `main`. Every branch gets a preview deployment.
- Email goes through the queue in `src/lib/email/queue.ts` (Resend). Never call Resend directly.

## Style
- Tailwind ocean theme: `ocean-*` backgrounds and text, `emerald` for actions, `amber` for Society/gold accents,
  `coral-300/400/500` for warnings (there is no `coral-600`). Cards are `rounded-2xl border border-ocean-800/60`.
- Plain, friendly wording on the site. No em dashes in user-facing text.
- Club screens (`/c/...`, `/clubs/...`, Club HQ, auctions, posters) use the shared classes in `src/lib/clubs/ui.ts`
  (CLUB_CARD, CLUB_INPUT, CLUB_BTN, CLUB_BTN_SECONDARY) and `font-serif font-semibold` for headings, not
  `font-display`. Buttons are `rounded-xl`, never pill-shaped.
- Comments explain why, briefly.

## Connecting new features (do this every time)
- New admin page: add it to `ADMIN_SECTIONS` in `src/lib/admin/sections.ts` (or to another section's `also` if it's a
  tab). The build fails if you don't (`scripts/check-admin-sections.mjs`).
- Anything that waits on Chris (a new status like 'pending' or 'open'): add a `queues` entry for it there. That alone
  puts it in the menu badge, the Dashboard and the AI team's morning session.
- New database table: describe it in `src/lib/ops/tableMap.ts` so the AI team can read it. The weekly review flags
  tables the map is missing.
- A new kind of worry the AI team should watch for (retired wording, a new number to track): update the worker's job or
  checklist in `src/lib/ops/workers.ts`.

## Rules for fixes
- Keep changes small and focused on the issue. Don't refactor unrelated code.
- Never add `Co-Authored-By`, Claude, or Anthropic attribution lines to commits or pull requests.
- Never put promotional, affiliate or third-party links in the site; only undergroundaquarium.com URLs. No exceptions
  (the Amazon affiliate links were removed in Dec 2026).
- Don't touch payments, Stripe, dues, sign-in, or database structure (SQL). If a fix needs any of these, stop and
  explain in a comment instead.
- Don't change data belonging to real members.
- Members' personal info (emails, phone numbers) never goes in a table the public can read. Seller contact details
  live in `listing_contacts` (private: owner and server only); the listing page reads them with `supabaseAdmin` and
  only shows them to signed-in members.
- Run `npx tsc --noEmit` before finishing; the change must type-check.
- Pull request descriptions: what was wrong, what changed, how to check it on the preview. Plain words.
