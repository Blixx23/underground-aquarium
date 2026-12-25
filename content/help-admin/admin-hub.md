---
title: The admin Home page and menu
category: Admin basics
summary: Where everything is in the admin menu, what Home's waiting list, counts and badges mean, how the menu works on phone and desktop, and what the email line at the top is telling you.
order: 10
keywords: admin home, stats, reports tabs, admin menu groups, admin panel, control panel, backend, waiting count, badges, admin menu, nav, things waiting on you, everything caught up, email health banner, new shops, tank reports, events
pages: /admin
---

Home, at /admin, shows what's waiting on you, who to follow up with today, the main numbers, a one-line check on email and the start of the AI team's latest brief. The menu has seven items, and each one opens a page with tabs across the top. A tab with something waiting shows its count, and the menu item shows the total for its tabs.

Under each waiting line, Home shows the oldest few items by name. Press the line to go to the screen where it's handled.

## Where is everything in the menu?
- **Home:** what's waiting, follow-ups, main numbers.
- **Shops:** Contacts (claims and fixes are on each shop's page), Stats (with Top Stores and Highlights in the row underneath), Wholesale. Shops members suggest show in a yellow bar on Contacts, and shops taken off the directory are linked at the bottom of the list.
- **Clubs:** Contacts (claims are on each club's page), The Society.
- **Members:** Members (search everyone, who's joining, with Give bubbles in the row underneath), Reports (posts, ads, members, tanks and reviews in one list), Feedback, Certificate orders.
- **Content:** To review (events, species requests, photos, videos and glossary terms in one list, with each on its own in the row underneath), Courses, Breeding guides.
- **Messages:** Email, Campaigns, Notify everyone.
- **Tools:** AI team, Renewals, Help.

When a tab has more than one page, they show in a smaller row under the tabs. Old addresses and bookmarks still open the right screen.

## How do I get to the admin area?
1. Sign in with an account that has admin rights (see [Admin access and roles](/admin/help/admin-access-and-roles)).
2. Open your profile page at [/profile](/profile).
3. In the **Settings** group, press **Admin**. This link only appears for admins.

You can also type /admin into the address bar. There is no Admin link in the site header or footer; the profile page link is the only one.

If you are signed out, /admin sends you to the sign-in page. If you are signed in but not an admin, you get the site's "not found" page, on purpose, so the admin area doesn't advertise itself.

## What does the number next to "Waiting on you" mean?
The number is the total of every queue listed in [What each count measures](/admin/help/admin-hub#what-each-count-measures).

**Known issue:** the Courses count is every course that is not published yet, including drafts you are deliberately keeping unpublished. As long as you have a draft course, Home will never say you're caught up. Workaround: read the individual lines instead of relying on the total.

## What is the email line with the colored dot?
On Home there's a card with a mail icon and a colored dot. It is a one-sentence verdict on the whole email system, and pressing it opens [Email](/admin/email). It has its own card because an email system that has stopped working looks exactly like one that is quiet. The possible messages, in the order they are checked:

- **Red:** "Mail is not going out. N messages have been waiting more than 30 minutes, which means the worker isn't running." Sending is on but mail is stuck in the queue.
- **Gray:** "Everything is paused. N messages waiting in the queue. Nothing sends until you turn sending on." The kill switch is on.
- **Amber:** "Sending is on, but nothing has ever gone out. Send yourself a test to prove the path works."
- **Red:** "X% of the last week bounced. Over 5% and mailbox providers start filtering you. Stop bulk sending and clean the list." Shown when bounces are 5% or more of delivered plus bounced over the last 7 days.
- **Amber:** "N spam complaints this week. Keep an eye on it; a handful is normal, a trend is not."
- **Amber:** "Sending is working. N messages gave up and are sitting in the failed list."
- **Green:** "Sending is working. N went out in the last 24 hours and nothing is stuck."
- **Red:** "The email health check couldn't run: " followed by the database error. The health check itself failed; see [Admin troubleshooting](/admin/help/admin-troubleshooting).

What to do about each one is covered in [Email queue and health](/admin/help/email-queue-and-health).

## What is the list on Home?
One line per queue that has something in it, with how many are waiting and how long the oldest has waited, oldest first. Press a line to open the page that handles it. When every queue is empty you see "Nothing is waiting. Every queue is empty."

## What each count measures
Each count is a live database count, taken fresh every time an admin page loads:

- **AI team findings:** findings with status new or open on /admin/ops.
- **Email:** messages in the email queue with status failed (they gave up after retries).
- **Society:** three queues that all add to the Society badge: membership applications still pending, award submissions waiting for review (/c/underground-aquarium-society/awards/review), and spawn logs with the judge or under appeal (/society/judge).
- **New shops:** member-suggested shops with status pending. See [New shops](/admin/help/new-shops-queue).
- **Store claims:** store claims with status pending.
- **Shop fixes:** shopper fix reports with status open.
- **Flagged posts and members:** member reports with status open.
- **Flagged tanks:** tank reports with status open. See [Tank reports](/admin/help/tank-reports-queue). Both add to the **Reports** badge.
- **Events:** community events with status pending. See [Reviewing community events](/admin/help/events-review).
- **Species:** species suggestions with status pending.
- **Species photos:** species photos with status pending.
- **Breeding videos:** breeding videos with status pending.
- **Glossary:** glossary suggestions with status pending.
- **Courses:** courses that are not published (drafts included).
- **Feedback:** feedback items with status New or In progress (both count).

All shops, Wholesale, Stats, Campaigns, Bubbles and Admin help have no count.

The list of queues lives in one file, src/lib/admin/sections.ts. The menu, the badges, Home and the AI team's morning session all read from it, so a queue added there shows up everywhere at once, and the site won't build if a new admin page is left out of it.

If one of these tables doesn't exist yet (for example, a feature whose SQL step hasn't been run), its count quietly shows as zero instead of breaking the page. A zero is therefore not proof a queue is working; see [Admin troubleshooting](/admin/help/admin-troubleshooting).

## How does the menu work?
On a computer the menu runs down the left. On a phone it's a row you swipe sideways, in the same order. An amber number means something under that item is waiting, and it matches the counts on Home. **Back to the site** takes you to the public side, which stays dark.

## Is the Society page part of the admin?
**The Society** tab under **Clubs** opens the Society's own officer page at /c/underground-aquarium-society/admin. That page is part of the clubs system, not the /admin area, so:

- If you're a site admin, it shows inside the admin with the same menu and light look. Officers who aren't site admins see it with the normal site header.
- Access is decided by your role in the Society's club roster (owner, admin or officer), not by your site admin flag. A site admin who is not on the Society roster as an officer sees "Officers only" and "You don't have permission to manage this club." See [Admin access and roles](/admin/help/admin-access-and-roles).

The Society count badge still works for every site admin, because it is counted on the admin side.

## Do the counts update on their own?
No. Counts are worked out when a page loads. After you clear items in a queue, the badge updates on the next page load or navigation. Most queue screens refresh the page for you after an action, so the badge usually drops right away. If a number looks stale, reload the page.

## Common problems
**I get "not found" at /admin.** Your account isn't flagged as an admin, or you are signed into a different account. See [Admin access and roles](/admin/help/admin-access-and-roles).

**Home says something is waiting but the queue looks empty.** Some screens filter differently from the count. Feedback counts both New and In progress, but the Feedback screen opens on the **New** tab; check **In progress**. Courses counts drafts. Email counts failed messages, which live on the failed list inside /admin/email (including rows marked "Not sent · on the do-not-email list").

**The email line is red and says the health check couldn't run.** The email health database function is missing or erroring. The rest of Home still works. See [Admin troubleshooting](/admin/help/admin-troubleshooting).

**A queue I know has items shows no badge.** The count query failed (for example, the table is missing) and was treated as zero. Open the queue page itself; if it errors too, the table or SQL step is missing.

**I can't find a screen on Home.** Home only lists what's waiting. Every screen is in the menu, listed at the top of this page.
