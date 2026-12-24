-- 0124: SEO content, Dec 23 2026. Safe to run more than once.
-- RUN THIS AFTER the matching code is live: the species text uses headings the old page can't show.
--  1. 15 real swaps, auctions and shows, January to May 2027 (goes live right away).
--  2. More text on 7 species pages, added after what's there now (goes live right away).
--  3. 4 new breeding guides, saved as DRAFTS. Nothing shows until you approve each one at
--     Admin, Breeding guides.

-- 1. Events. Dates and times come from each host's own page or event listing.
-- Every event needs an owner, so these belong to the first admin account (yours), and you can edit them.
insert into public.events (slug, created_by, host_kind, title, description, starts_at, ends_at, timezone, is_online,
  venue_name, address, city, state, postal_code, lat, lng, status, show_in_directory) values
  ($t$greenwater-fish-swap-tinley-park-jan-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Greenwater Aquarist Society Fish Swap and Auction$t$, $t$Buy fish, plants and dry goods straight from local breeders and vendors. Free to get in, and open to the public. The club meeting and a small auction follow at 1 pm.

Hosted by Greenwater Aquarist Society. Plans can change, so check with the host before you travel.$t$, timestamp '2027-01-09 10:00' at time zone 'America/Chicago', timestamp '2027-01-09 13:00' at time zone 'America/Chicago', 'America/Chicago', false, $t$Zion Lutheran Church$t$, $t$17100 69th Ave$t$, $t$Tinley Park$t$, 'IL', $t$60477$t$, 41.57, -87.79, 'published', true),
  ($t$nj-frag-fest-flemington-jan-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$NJ Frag Fest 2027$t$, $t$A one-day coral show and frag sale with vendors from around the region.

Hosted by NJ Frag Fest. Plans can change, so check with the host before you travel.$t$, timestamp '2027-01-09 10:00' at time zone 'America/New_York', timestamp '2027-01-09 17:00' at time zone 'America/New_York', 'America/New_York', false, $t$Flemington Elks Lodge$t$, $t$165 State Route 31$t$, $t$Flemington$t$, 'NJ', null, 40.51, -74.86, 'published', true),
  ($t$gcca-fish-swap-northbrook-jan-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$GCCA Tropical Fish Swap Meet (January)$t$, $t$Cichlids, catfish and plecos, bettas, shrimp, livebearers, discus, tetras, plants and gear from hobby breeders. $5 to get in.

Hosted by Greater Chicago Cichlid Association. Plans can change, so check with the host before you travel.$t$, timestamp '2027-01-17 10:00' at time zone 'America/Chicago', timestamp '2027-01-17 13:00' at time zone 'America/Chicago', 'America/Chicago', false, $t$Hilton Chicago Northbrook$t$, $t$2855 N Milwaukee Ave$t$, $t$Northbrook$t$, 'IL', $t$60062$t$, 42.13, -87.83, 'published', true),
  ($t$silicon-valley-coral-show-sunnyvale-jan-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Silicon Valley Coral Farmers Market (Coral Show)$t$, $t$Live coral and frags from several vendors in one room. $5 to get in.

Hosted by Coral Farmers Market. Plans can change, so check with the host before you travel.$t$, timestamp '2027-01-23 11:00' at time zone 'America/Los_Angeles', timestamp '2027-01-23 16:00' at time zone 'America/Los_Angeles', 'America/Los_Angeles', false, $t$The Domain Hotel$t$, $t$1085 E El Camino Real$t$, $t$Sunnyvale$t$, 'CA', null, 37.37, -122.04, 'published', true),
  ($t$sacramento-coral-show-jan-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Sacramento Coral Show (January)$t$, $t$Live coral and frags from several vendors. Doors open at 11 am. $5 to get in.

Hosted by Coral Farmers Market. Plans can change, so check with the host before you travel.$t$, timestamp '2027-01-24 11:00' at time zone 'America/Los_Angeles', null, 'America/Los_Angeles', false, $t$Hilton Garden Inn Sacramento$t$, $t$20 Advantage Ct$t$, $t$Sacramento$t$, 'CA', null, 38.58, -121.49, 'published', true),
  ($t$michigan-coral-expo-lansing-jan-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Michigan Coral Expo (Lansing Frag Swap)$t$, $t$A long-running reef show and frag swap for mid-Michigan. Doors open at 11 am.

Hosted by Reeforama. Plans can change, so check with the host before you travel.$t$, timestamp '2027-01-31 11:00' at time zone 'America/Detroit', null, 'America/Detroit', false, null, $t$6820 S Cedar St$t$, $t$Lansing$t$, 'MI', $t$48911$t$, 42.73, -84.56, 'published', true),
  ($t$florida-frag-swap-lakeland-feb-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Florida Frag Swap 2027$t$, $t$A saltwater show run by hobbyists: buy, sell and trade corals, with vendors, a raffle and a kids corner.

Hosted by Florida Frag Swap. Plans can change, so check with the host before you travel.$t$, timestamp '2027-02-06 11:00' at time zone 'America/New_York', timestamp '2027-02-06 16:00' at time zone 'America/New_York', 'America/New_York', false, $t$RP Funding Center$t$, $t$701 W Lime St$t$, $t$Lakeland$t$, 'FL', $t$33815$t$, 28.04, -81.95, 'published', true),
  ($t$gcca-fish-swap-northbrook-feb-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$GCCA Tropical Fish Swap Meet (February)$t$, $t$Cichlids, catfish and plecos, bettas, shrimp, livebearers, discus, tetras, plants and gear from hobby breeders. $5 to get in.

Hosted by Greater Chicago Cichlid Association. Plans can change, so check with the host before you travel.$t$, timestamp '2027-02-28 10:00' at time zone 'America/Chicago', timestamp '2027-02-28 13:00' at time zone 'America/Chicago', 'America/Chicago', false, $t$Hilton Chicago Northbrook$t$, $t$2855 N Milwaukee Ave$t$, $t$Northbrook$t$, 'IL', $t$60062$t$, 42.13, -87.83, 'published', true),
  ($t$atlanta-spring-fish-swap-marietta-mar-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Atlanta Area Aquarium Association Spring Swap$t$, $t$The club's spring swap meet: fish, plants and gear from local hobbyists.

Hosted by Atlanta Area Aquarium Association. Plans can change, so check with the host before you travel.$t$, timestamp '2027-03-06 10:00' at time zone 'America/New_York', timestamp '2027-03-06 14:00' at time zone 'America/New_York', 'America/New_York', false, $t$American Legion Post 29$t$, $t$921 Gresham Ave$t$, $t$Marietta$t$, 'GA', $t$30060$t$, 33.95, -84.55, 'published', true),
  ($t$burlington-aquarium-expo-mar-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Burlington Aquarium Fish, Frag and Reptile Expo$t$, $t$The Tropical Fish Club of Burlington's yearly expo, with hobby breeders, door prizes and a raffle. Free to get in, or $5 for early entry at 11:30.

Hosted by Tropical Fish Club of Burlington. Plans can change, so check with the host before you travel.$t$, timestamp '2027-03-20 12:00' at time zone 'America/New_York', timestamp '2027-03-20 15:00' at time zone 'America/New_York', 'America/New_York', false, $t$Delta Hotel$t$, $t$Williston Rd$t$, $t$South Burlington$t$, 'VT', null, 44.47, -73.17, 'published', true),
  ($t$fin-dig-sacramento-apr-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$FIN-DIG 2027 Aquarium Convention$t$, $t$A full weekend from the Sacramento Aquarium Society: two auctions, a vendor floor, talks on fish, plants and invertebrates, an aquascaping workshop and a Saturday banquet.

Hosted by Sacramento Aquarium Society. Plans can change, so check with the host before you travel.$t$, timestamp '2027-04-03 09:00' at time zone 'America/Los_Angeles', timestamp '2027-04-04 18:00' at time zone 'America/Los_Angeles', 'America/Los_Angeles', false, $t$Wyndham Sacramento$t$, $t$5321 Date Ave$t$, $t$Sacramento$t$, 'CA', $t$95841$t$, 38.58, -121.49, 'published', true),
  ($t$gcca-fish-swap-northbrook-apr-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$GCCA Tropical Fish Swap Meet (April)$t$, $t$Cichlids, catfish and plecos, bettas, shrimp, livebearers, discus, tetras, plants and gear from hobby breeders.

Hosted by Greater Chicago Cichlid Association. Plans can change, so check with the host before you travel.$t$, timestamp '2027-04-04 10:00' at time zone 'America/Chicago', timestamp '2027-04-04 13:00' at time zone 'America/Chicago', 'America/Chicago', false, $t$Hilton Chicago Northbrook$t$, $t$2855 N Milwaukee Ave$t$, $t$Northbrook$t$, 'IL', $t$60062$t$, 42.13, -87.83, 'published', true),
  ($t$atlanta-spring-auction-marietta-apr-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Atlanta Area Aquarium Association Spring Mega Auction$t$, $t$The club's big spring auction. It starts at 10 am and runs until the last lot is sold.

Hosted by Atlanta Area Aquarium Association. Plans can change, so check with the host before you travel.$t$, timestamp '2027-04-04 10:00' at time zone 'America/New_York', null, 'America/New_York', false, $t$American Legion Post 29$t$, $t$921 Gresham Ave$t$, $t$Marietta$t$, 'GA', $t$30060$t$, 33.95, -84.55, 'published', true),
  ($t$portland-coral-show-beaverton-apr-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Portland Coral Show$t$, $t$Live coral and frags from several vendors. $5 to get in.

Hosted by Coral Farmers Market and Reef Raft USA. Plans can change, so check with the host before you travel.$t$, timestamp '2027-04-18 11:00' at time zone 'America/Los_Angeles', timestamp '2027-04-18 15:00' at time zone 'America/Los_Angeles', 'America/Los_Angeles', false, $t$Hilton Garden Inn Portland/Beaverton$t$, $t$15520 NW Gateway Ct$t$, $t$Beaverton$t$, 'OR', null, 45.49, -122.8, 'published', true),
  ($t$sacramento-coral-show-may-2027$t$, (select p.id from public.profiles p join auth.users u on u.id = p.id where p.is_admin order by u.created_at limit 1), 'member', $t$Sacramento Coral Show (May)$t$, $t$Live coral and frags from several vendors. $5 to get in, and free for kids 12 and under.

Hosted by Coral Farmers Market and Reef Raft USA. Plans can change, so check with the host before you travel.$t$, timestamp '2027-05-02 11:00' at time zone 'America/Los_Angeles', timestamp '2027-05-02 15:00' at time zone 'America/Los_Angeles', 'America/Los_Angeles', false, $t$Hilton Garden Inn Sacramento$t$, $t$20 Advantage Ct$t$, $t$Sacramento$t$, 'CA', null, 38.58, -121.49, 'published', true)
on conflict (slug) do nothing;

-- 2. Species pages. Skipped if the text is already there.
update public.species set body = rtrim(coalesce(body, '')) || E'\n\n' || $t$## The keyhole mark

The name comes from a dark, keyhole-shaped blotch on each side, usually joined to a bar that runs up toward the dorsal fin. A dark line through the eye completes the look. Don't worry if the pattern changes. A nervous or newly added keyhole turns blotchy and dark, and settles back to tan and cream once it feels safe.

## Is it a good community cichlid?

It is one of the calmest cichlids you can buy. It rarely digs or uproots plants, and it backs away from trouble instead of starting it. That's also its weak spot: pushy tankmates will keep it hidden and away from food. Give it a planted tank with wood, caves and dim areas, and calm company. Pairs guard a small area while they have eggs or fry, but they are mild about it.

## Common mistakes

Keeping it with boisterous barbs or larger, rougher cichlids. Leaving the tank bare, so it hides all day. Expecting it to compete for food: drop some sinking food near its favorite cover so it gets a share.$t$
  where slug = 'keyhole-cichlid' and position($t$## The keyhole mark$t$ in coalesce(body, '')) = 0;

update public.species set body = rtrim(coalesce(body, '')) || E'\n\n' || $t$## Is it really a shark?

No. The Rainbow Shark is a freshwater fish in the carp and minnow family. The upright, triangular dorsal fin and the way it cruises the bottom give it the name.

## Rainbow Shark or Red Tail Shark?

They are close relatives and are often mixed up. A Rainbow Shark has red or orange on all of its fins, with a gray to black body. A [Red Tail Shark](/species/red-tail-shark) has a black body with color only on the tail. There is also a pale, pink-bodied albino Rainbow Shark, which needs the same care. Don't keep the two together: they see each other as rivals.

## Choosing tankmates

Young ones are often shy and easygoing, then become territorial as they grow. Pick active fish that use the middle and top of the tank, and add the shark last so it doesn't claim the whole tank first. Avoid other bottom dwellers, slow fish with long fins, and anything with a similar shape.

## Common mistakes

Keeping two in one tank. Buying a small one for a small tank and planning to upgrade later. Leaving the lid off: they can jump, especially when new.$t$
  where slug = 'rainbow-shark' and position($t$## Is it really a shark?$t$ in coalesce(body, '')) = 0;

update public.species set body = rtrim(coalesce(body, '')) || E'\n\n' || $t$## Chindongo or Pseudotropheus demasoni?

They are the same fish. It was described in 1994 as Pseudotropheus demasoni and later moved to the genus Chindongo, so you'll see both names in shops and older books. It comes from the Tanzanian side of Lake Malawi.

## Males and females look alike

Both sexes have the same dark and light blue bars, which is unusual for a mbuna. That makes it hard to pick a balanced group by eye, and it's another reason to buy a good number of young fish and raise them together.

## Why the group has to be big

Demasoni save their worst behavior for each other. In a small group, one fish gets singled out and often killed. In a big group the chasing is spread around. Use plenty of rockwork that breaks up lines of sight. Be careful with other blue, barred mbuna, which they treat as rivals.

## Feeding

In the lake they graze algae off the rocks. Base the diet on spirulina and other plant-heavy foods, and keep rich, meaty foods to a rare treat. Heavy, fatty feeding is linked with Malawi bloat in plant-eating mbuna.$t$
  where slug = 'demasoni-cichlid' and position($t$## Chindongo or Pseudotropheus demasoni?$t$ in coalesce(body, '')) = 0;

update public.species set body = rtrim(coalesce(body, '')) || E'\n\n' || $t$## What is a stargazer goldfish?

It's another name for the Celestial Eye, a fancy goldfish bred so that its eyes point straight up. It has no dorsal fin, a long smooth back and a double tail. In Japan it is called chotengan, which refers to looking up at the heavens. The eyes look normal in newly hatched fry and turn upward as the young fish grow.

## Celestial, Bubble Eye or Telescope?

All three have unusual eyes, but they are easy to tell apart. A Celestial's eyes stick out and point up. A [Bubble Eye](/species/bubble-eye-goldfish) has soft, fluid-filled sacs under its eyes. A Telescope's eyes stick out to the sides, and it has a dorsal fin.

## Setting up the tank

Keep it simple and soft: a bare or fine sand bottom, smooth decor, silk or live plants, and gentle flow. Cover filter intakes with a sponge. Feed in the same spot at the same time each day so the fish learns where to look.

## Common mistakes

Keeping it with fast goldfish such as commons and comets, which eat everything first. Using sharp rocks or stiff plastic plants. Keeping it in a bowl: like all goldfish, it makes a lot of waste and needs real filtration and regular water changes.$t$
  where slug = 'celestial-eye-goldfish' and position($t$## What is a stargazer goldfish?$t$ in coalesce(body, '')) = 0;

update public.species set body = rtrim(coalesce(body, '')) || E'\n\n' || $t$## Not the marine butterflyfish

"Freshwater butterflyfish" is another name for this fish, but it isn't related to the bright yellow and white butterflyfish of coral reefs. This one is an old African line related to the bonytongues, such as [arowanas](/species/silver-arowana). The name comes from its large pectoral fins, which spread like wings when you look down from above.

## A tank built for the surface

What matters most is floor space at the top, not depth. Keep the flow gentle, leave open surface between floating plants, and use a tight lid with every gap covered. It hunts by lying still under the surface, so strong filter flow wears it out.

## Feeding

It takes food from the surface and usually ignores anything that sinks. Offer crickets, flies, mealworms and other small insects, and floating pellets or frozen food once it learns to take them. New fish may only accept live insects at first.

## Common mistakes

Leaving a gap in the lid. Adding small surface fish such as [guppies](/species/guppy), which end up as food. Keeping it with fin nippers, which go for the long rays trailing under its body.$t$
  where slug = 'african-butterfly-fish' and position($t$## Not the marine butterflyfish$t$ in coalesce(body, '')) = 0;

update public.species set body = rtrim(coalesce(body, '')) || E'\n\n' || $t$## Red Devil or Midas Cichlid?

Amphilophus labiatus is the true Red Devil. The very similar [Midas Cichlid](/species/midas-cichlid) is Amphilophus citrinellus. A classic Red Devil has a longer, more pointed head and, often, thick rubbery lips. A Midas is usually deeper bodied with a blunter head. The lips can shrink in an aquarium, and the two have been crossed for years, so many fish sold under either name are hybrids.

## Color

Not every Red Devil is red. Many wild fish are gray or brown with dark markings. The orange, red, pink and white fish in shops are color forms, and some keep black patches on the lips and fins.

## Living with one

It learns to recognize its owner and will beg for food, which is why people love it. It will also move anything it can. Set rocks directly on the glass before adding sand, protect the heater, and expect plants to be dug up. Feed a good cichlid pellet as the base diet. It eats and wastes a lot, so plan on strong filtration and big, regular water changes.

## Common mistakes

Buying a cute 2 inch fish with no plan for the adult. Adding tankmates and hoping it will calm down. Skimping on filtration.$t$
  where slug = 'red-devil-cichlid' and position($t$## Red Devil or Midas Cichlid?$t$ in coalesce(body, '')) = 0;

update public.species set body = rtrim(coalesce(body, '')) || E'\n\n' || $t$## Striped Panchax and Golden Wonder are the same fish

Both are Aplocheilus lineatus. The striped panchax is the wild form, with rows of shining scales and dark bars toward the tail, clearest on females. The golden wonder is a golden form bred for the aquarium. Care is the same for both.

## Choosing tankmates

If a fish fits in its mouth, it's food. Leave out small tetras, fry and dwarf shrimp. It does well with peaceful fish that are too big to swallow and stay in the middle or bottom of the tank, such as medium barbs, larger rasboras and corydoras.

## Tank setup and feeding

Give it floating plants for cover and gentle flow at the top. It hunts at the surface, so use floating foods: insects, frozen bloodworms and brine shrimp, and a good floating pellet or flake.

## Common mistakes

Leaving gaps in the lid. Trusting it with small fish because it looks calm in the shop. Keeping several males in a small tank, where they squabble.$t$
  where slug = 'golden-wonder-killifish' and position($t$## Striped Panchax and Golden Wonder are the same fish$t$ in coalesce(body, '')) = 0;

-- If a species linked in that text isn't in the library, keep its name and drop the link.
do $d$
declare l text;
begin
  foreach l in array array['red-tail-shark','bubble-eye-goldfish','silver-arowana','midas-cichlid','guppy'] loop
    if not exists (select 1 from public.species where slug = l) then
      update public.species
        set body = regexp_replace(body, '\[([^]]+)\]\(/species/' || l || '\)', '\1', 'g')
        where body like '%(/species/' || l || ')%'
          and slug in ('keyhole-cichlid','rainbow-shark','demasoni-cichlid','celestial-eye-goldfish','african-butterfly-fish','red-devil-cichlid','golden-wonder-killifish');
    end if;
  end loop;
end $d$;

-- 3. Breeding guide drafts. A guide that already exists is left alone.
insert into public.breeding_guides (slug, species_slug, award_species_id, seo_title, summary, intro, facts, sections, faq, is_published, review_notes, drafted_at, draft_cost_cents)
select $t$candy-cane-tetra$t$, $t$candy-cane-tetra$t$, (select id from public.club_award_species where species_slug = 'candy-cane-tetra' limit 1),
  $t$How to Breed Candy Cane Tetras (HY511)$t$, $t$Candy cane tetras scatter eggs over fine plants and give no care. Learn how to sex them, set up soft water, and raise the fry.$t$, $t$The candy cane tetra, also sold as HY511, is one of the more willing tetras to spawn, and its fry are easier to feed than many. There isn't much published about this exact fish. This guide leans on a detailed report from a Potomac Valley Aquarium Society breeder, plus what is known from its close relatives. Because its exact identity is unclear, keep it apart from rosy and ornate tetras if you want to know what you're raising.$t$,
  $j${"method": "Egg scatterer, no parental care", "sexing": "Males larger and brighter with a long, pointed dorsal fin; females rounder with a shorter, oval dorsal that shows more white", "group": "One pair, or two males with one female", "breeding_tank": "10 to 20 gallons for a pair, with java moss, dim light and a sponge filter", "conditioning": "1 to 2 weeks of live and frozen foods, twice a day", "trigger": "Soft, slightly acidic water, rich feeding and a move to the breeding tank", "spawn": "Not well documented; one breeder raised an estimated 400 or more fry from repeated spawns", "eggs": "Related tetras hatch in about 24 to 36 hours", "fry": "Related tetras swim freely about 3 to 5 days after hatching", "first_foods": "Newly hatched brine shrimp, with infusoria on hand for the smallest fry", "grow_out": "About half an inch at 4 weeks in one breeder's report", "parents": "No care; remove the adults, since related tetras eat their eggs"}$j$::jsonb,
  $j$[{"heading": "Setting up the breeding tank", "text": "Use a separate tank of 10 to 20 gallons for a pair. Cover the bottom with java moss or a spawning mop so eggs fall out of reach. A sponge filter on gentle flow is safest for fry.\n\nThe everyday range for this fish is {{temp}}°F, pH {{ph}} and {{gh}} dGH. For spawning, aim for the soft, acidic end of that. The breeder whose report we used had tannin-stained water at pH 6 and 76°F. Keep the light low: many tetra eggs are thought to be sensitive to bright light."}, {"heading": "Choosing and conditioning a pair", "text": "Adults are easy to sex. Males are larger and more colorful, with a dorsal fin that grows into a long point. Females are thicker in the body, and their dorsal is shorter, rounder and shows more white.\n\nStart with a group of six or more young fish and let them grow up together. Feed live and frozen foods such as brine shrimp, daphnia and bloodworms twice a day for a week or two, until the female is clearly full of eggs."}, {"heading": "Spawning: what you will see", "text": "The male spreads his fins and displays beside the female, then drives her into the plants. Many tetras spawn in the early morning, though the breeder in our report suspected an evening spawn.\n\nYou may not see any of it. A female that is suddenly slimmer is the best clue. Take the adults out once you think they have spawned."}, {"heading": "Eggs", "text": "The eggs are small and hard to spot in moss. We haven't found a published hatch time for this fish. Its close relatives hatch in about 24 to 36 hours, and the fry hang still for a few days while they use up the yolk.\n\nKeep the tank dim and still. In the report we used, the first fry were seen about five days after the adults went into the breeding tank."}, {"heading": "Raising the fry", "text": "The fry are large enough to eat newly hatched brine shrimp early on, which makes them easier than many tetras.\n\n- Week 1: newly hatched brine shrimp two or three times a day. Offer infusoria too, in case some are too small.\n- Week 2: keep up the brine shrimp and start finely crushed flake at about day 10.\n- Weeks 3 to 4: more crushed flake and small frozen foods.\n\nFull, orange bellies mean they are eating well. Siphon out leftovers, and make small water changes with water that matches."}, {"heading": "Growing out", "text": "Growth is fairly fast. The fry have the adult shape by about 10 days, and can reach half an inch at about four weeks. Spread them out as they grow. Large batches quickly outgrow a small tank, so have grow-out space ready."}, {"heading": "Common mistakes", "text": "- Leaving the adults in with the eggs.\n- Bright light over the spawning tank.\n- Mixing with rosy or ornate tetras, which may cross with them.\n- Big water changes while the fry are tiny."}]$j$::jsonb,
  $j$[{"q": "How do you tell male and female candy cane tetras apart?", "a": "Look at the dorsal fin. The male's grows long and pointed, and he is larger and brighter. The female is rounder, with a shorter, oval dorsal that shows more white."}, {"q": "How long do candy cane tetra eggs take to hatch?", "a": "There's no published figure we trust for this exact fish. Closely related tetras hatch in about 24 to 36 hours and swim freely a few days later."}, {"q": "Can candy cane tetras crossbreed with rosy tetras?", "a": "It may be possible. They are very closely related, and the candy cane tetra may itself be a hybrid. Keep them apart if you plan to breed either one."}]$j$::jsonb,
  false, $t$Fact-check confidence: medium.

Main source: a Potomac Valley Aquarium Society breeder's article (Don Kinyon, 2018): two males and one female, pH 6.0, 76F, java moss, first fry about five days after the move, crushed flake at day 10, half an inch at about four weeks, over 400 fry estimated.

Worth confirming:
- Hatch and free-swimming times come from related tetras (black neon, serpae), and the guide says so.
- The breeder used a 40 gallon tank. 10 to 20 gallons for a pair is general tetra practice.$t$, now(), 0
where exists (select 1 from public.species where slug = 'candy-cane-tetra')
  and not exists (select 1 from public.breeding_guides where species_slug = 'candy-cane-tetra' or slug = 'candy-cane-tetra');

insert into public.breeding_guides (slug, species_slug, award_species_id, seo_title, summary, intro, facts, sections, faq, is_published, review_notes, drafted_at, draft_cost_cents)
select $t$starlight-bristlenose-pleco$t$, $t$starlight-bristlenose-pleco$t$, (select id from public.club_award_species where species_slug = 'starlight-bristlenose-pleco' limit 1),
  $t$How to Breed Starlight Bristlenose Plecos (L183)$t$, $t$Starlight bristlenose plecos (L183) spawn in caves, and the male guards the eggs. Soft, warm, acidic water is the key to breeding them.$t$, $t$Ancistrus dolichopterus, the starlight bristlenose or L183, breeds much like the common bristlenose, with one big difference: it comes from the blackwater of Brazil's Rio Negro and usually needs soft, acidic water before it will spawn. Get the water right and the rest is familiar: a tight cave, a guarding male, and fry that graze from the start. Expect smaller broods than a common bristlenose, and don't be surprised if a first-time father eats the eggs.$t$,
  $j${"method": "Cave spawner: the male guards the eggs", "sexing": "Males grow long, branching bristles on top of the snout; females have none, or a short row along the edge", "group": "One male with one or two females", "breeding_tank": "30 gallons or more, with snug caves, driftwood, soft water and good flow", "conditioning": "2 to 4 weeks of vegetables, algae wafers and some meaty frozen food", "trigger": "Soft, acidic water and a large, slightly cooler water change", "spawn": "Commonly about 40 to 50 eggs", "eggs": "Hatch in about 4 to 7 days", "fry": "Live on the yolk sac for about a week, then start grazing", "first_foods": "Blanched vegetables, algae wafers and biofilm on wood", "grow_out": "Slow and steady; expect several months to reach a sellable size", "parents": "The male fans and guards the eggs and new fry; young males may eat a first clutch"}$j$::jsonb,
  $j$[{"heading": "Setting up the breeding tank", "text": "Give a pair or trio a tank of 30 gallons or more to themselves. Add driftwood, which they rasp on, and several caves. A good cave is a tube with one closed end, just wide enough for the male to fit with his fins against the sides. Offer a few sizes and let him choose.\n\nWater matters most. The everyday range is {{temp}}°F, pH {{ph}} and {{gh}} dGH. For breeding, stay at the soft, acidic end. Many keepers mix in reverse osmosis water and use leaf litter or driftwood for tannins. Change the water slowly over weeks, not in one go, and keep strong aeration, since warm water holds less oxygen."}, {"heading": "Choosing and conditioning a pair", "text": "Adult males have long, branching bristles on top of the snout. Females have none, or a short fringe along the edge of the snout, and look wider from above when full of eggs.\n\nMake sure you have the right fish. Several black, white-spotted bristlenoses are sold as starlight, including L182. L183 has a wide white edge on the dorsal and tail fins when young.\n\nFeed zucchini, green beans, algae wafers and some frozen bloodworms or shrimp for a few weeks. Keep the water clean, since heavy feeding fouls it quickly."}, {"heading": "Spawning: what you will see", "text": "The male picks a cave, cleans it and sits in the entrance. A ready female follows him in, and he may trap her there for hours. She lays a cluster of orange eggs, then leaves.\n\nIf nothing happens after some weeks of good feeding, try a large water change with water that is slightly cooler but still inside the everyday range. It copies the start of the rainy season."}, {"heading": "Eggs", "text": "Clutches are small, commonly about 40 to 50 eggs. The male fans them with his fins and rarely leaves. They hatch in about 4 to 7 days, faster in warmer water.\n\nA first-time male may eat or throw out the eggs. If he does it again and again, some breeders move the next clutch to an egg tumbler. Fungus is a risk either way, so remove white eggs."}, {"heading": "Raising the fry", "text": "New fry have a big yolk sac and stay in the cave for about a week. Once the yolk is gone, they spread out and start to eat.\n\n- Week 1: no food needed while the yolk sac is showing.\n- Weeks 2 to 4: blanched zucchini, green beans and lettuce, plus algae wafers and wood to graze.\n- Week 5 onward: add small sinking pellets and a little powdered meaty food.\n\nKeep food in front of them most of the time, and take out old vegetables daily. Losses are usually from hunger or dirty water."}, {"heading": "Growing out", "text": "Starlight fry grow more slowly than common bristlenoses. Give them space, wood and steady water, and make water changes with water of the same softness. Sudden changes in hardness or pH are hard on young fish."}, {"heading": "Common mistakes", "text": "- Hard, alkaline water. The adults may live in it, but they often won't spawn.\n- Caves that are too wide, so the male can't guard the entrance.\n- Pulling the eggs too soon. Give the male a few tries.\n- Keeping them with common bristlenoses. The two may cross."}]$j$::jsonb,
  $j$[{"q": "How many eggs does a starlight bristlenose pleco lay?", "a": "Commonly about 40 to 50, fewer than many common bristlenoses."}, {"q": "How long do L183 eggs take to hatch?", "a": "About 4 to 7 days, depending on temperature. The fry then live on their yolk sac for about another week."}, {"q": "Do starlight bristlenose plecos need soft water to breed?", "a": "Usually, yes. They come from the soft, acidic blackwater of the Rio Negro, and breeders report that spawning is fairly straightforward once the water is right."}, {"q": "How do you tell a male starlight bristlenose from a female?", "a": "Adult males have long, branching bristles on top of the snout. Females have none, or a short row along the edge."}]$j$::jsonb,
  false, $t$Fact-check confidence: medium to high.

Sources: PlanetCatfish (about 50 eggs, straightforward once blackwater conditions are met), ScotCat (hatch about 5 days, yolk about 7 days, then vegetables), two Potomac Valley Aquarium Society spawning reports (about 40 eggs, first-time male ate some), a PlanetCatfish breeding report (egg tumbler, fungus).

Worth confirming:
- Grow-out speed: sources agree it is slow but give no firm figure.
- Crossing with common bristlenoses is general advice for Ancistrus, not documented for L183.$t$, now(), 0
where exists (select 1 from public.species where slug = 'starlight-bristlenose-pleco')
  and not exists (select 1 from public.breeding_guides where species_slug = 'starlight-bristlenose-pleco' or slug = 'starlight-bristlenose-pleco');

insert into public.breeding_guides (slug, species_slug, award_species_id, seo_title, summary, intro, facts, sections, faq, is_published, review_notes, drafted_at, draft_cost_cents)
select $t$vampire-crab$t$, $t$vampire-crab$t$, (select id from public.club_award_species where species_slug = 'vampire-crab' limit 1),
  $t$How to Breed Vampire Crabs (Geosesarma dennerle)$t$, $t$Vampire crabs breed in a humid paludarium with no saltwater needed. Females carry the eggs, and tiny, fully formed crabs hatch out.$t$, $t$Vampire crabs are among the few crabs you can breed at home without saltwater. The female carries a small clutch of large eggs under her belly, and miniature crabs hatch out with no swimming larval stage. The hard part isn't getting eggs. It's keeping the babies alive, because the adults will eat them.$t$,
  $j${"method": "Egg carrier: the female carries the eggs and fully formed crabs hatch", "sexing": "Look underneath: males have a narrow, pointed belly flap, females a wide, rounded one", "group": "One male with two or three females", "breeding_tank": "Paludarium of 10 gallons or more, mostly damp land, with shallow water and a tight lid", "conditioning": "Varied food: crab or fish pellets, small insects, leaf litter and a little fruit or vegetable", "trigger": "No special trigger; steady warmth, high humidity and good food", "spawn": "Commonly reported as 20 to 80 eggs", "eggs": "Carried under the belly for several weeks; about a month is often reported", "fry": "Hatch as tiny crabs with no larval stage", "first_foods": "Finely crushed flake, springtails and leaf litter", "grow_out": "Mature at about 6 months", "parents": "No care after hatching; adults eat the young"}$j$::jsonb,
  $j$[{"heading": "Setting up the breeding tank", "text": "Vampire crabs live mostly on land, so use a paludarium and not a filled aquarium. Make most of the floor damp soil, moss and leaf litter, with cork bark, plants and small caves for cover. Add a shallow area of dechlorinated fresh water that is easy to climb out of.\n\nKeep it at {{temp}}°F with high humidity, and mist it daily. Leave a little airflow so it doesn't go stale. They climb well and slip through small gaps, so the lid has to fit tightly."}, {"heading": "Choosing a group", "text": "Turn a crab over gently, or look through the glass from below. A male's belly flap is narrow and pointed. A female's is wide and rounded, which is where she carries the eggs.\n\nKeep one male with two or three females, so no female is chased all the time and males don't fight. Most vampire crabs for sale have been wild caught, so ask for captive-bred ones. They settle in better, and it takes pressure off the wild crabs."}, {"heading": "Mating and carrying eggs", "text": "Mating is quick and often happens at night, so you may never see it. Afterward the female holds the eggs under her belly flap, where they show as a cluster of round beads. Clutches are commonly reported as 20 to 80 eggs.\n\nShe carries them for several weeks, often about a month, and usually hides. Don't handle or move her unless you must. The eggs are held loosely in this group of crabs and can be dropped."}, {"heading": "When the babies hatch", "text": "The young hatch as complete little crabs, only a few millimeters across. There's no larval stage and no need for salt water.\n\nMove them to their own container as soon as you see them, or move the mother out once she has released them. Adults will hunt them. If you leave them in, thick moss and leaf litter will save some."}, {"heading": "Raising the baby crabs", "text": "Use a small, covered container set up like the main tank: damp soil, moss, leaf litter, tiny hiding spots and a very shallow dish of water.\n\n- Weeks 1 to 4: a light scatter of finely crushed flake or crab food, plus springtails.\n- Months 2 to 3: add small pieces of pellet and frozen food.\n- Month 4 onward: the adult diet in small pieces.\n\nFeed small amounts and take out leftovers before they mold. Young crabs molt often and need calcium, so keep dried leaves and a little cuttlebone in with them."}, {"heading": "Growing out", "text": "Babies grow at different speeds, and bigger ones pick on smaller ones. Give them many hiding places and separate them by size if you're losing some. Vampire crabs are commonly said to mature at about six months."}, {"heading": "Common mistakes", "text": "- Keeping them in a filled aquarium. They need land and can drown.\n- Leaving the babies with the adults.\n- Letting the tank dry out, which causes bad molts.\n- Keeping several males in a small tank."}]$j$::jsonb,
  $j$[{"q": "Do vampire crabs need saltwater to breed?", "a": "No. The young hatch as tiny crabs, with no larval stage, so fresh water and damp land are all they need."}, {"q": "How many babies do vampire crabs have?", "a": "Clutches are commonly reported as 20 to 80 eggs. Far fewer survive if the babies stay with the adults."}, {"q": "How long do vampire crabs carry their eggs?", "a": "Several weeks. About a month is often reported, and cooler tanks may take longer."}, {"q": "How do you tell a male vampire crab from a female?", "a": "Look at the belly flap. It's narrow and pointed on a male, and wide and rounded on a female."}]$j$::jsonb,
  false, $t$Fact-check confidence: medium.

Sources: Garnelio (20 to 80 eggs, several weeks, adults eat young, V and U shaped belly flaps), Maidenhead Aquatics (no larval stage), Wikipedia (mature at about six months), Tropical Fish Hobbyist on a related Geosesarma (eggs held loosely, handle females with care), National Geographic (most in the trade are wild caught).

Worth confirming:
- Carrying time: 'several weeks' is solid, 'about a month' is commonly repeated but not well documented. A related species took more than eight weeks.$t$, now(), 0
where exists (select 1 from public.species where slug = 'vampire-crab')
  and not exists (select 1 from public.breeding_guides where species_slug = 'vampire-crab' or slug = 'vampire-crab');

insert into public.breeding_guides (slug, species_slug, award_species_id, seo_title, summary, intro, facts, sections, faq, is_published, review_notes, drafted_at, draft_cost_cents)
select $t$axolotl$t$, $t$axolotl$t$, (select id from public.club_award_species where species_slug = 'axolotl' limit 1),
  $t$How to Breed Axolotls: Eggs, Hatching and Larvae$t$, $t$Axolotls can lay hundreds of eggs at once. Learn how to sex them, hatch the eggs and raise the larvae, and why to plan homes first.$t$, $t$Breeding axolotls is easy. Raising the young well is the hard part. One female can lay hundreds of eggs, sometimes more than a thousand, and the larvae need live food every day and start biting each other within days. Before you put a pair together, check that axolotls are legal where you live, and be sure you have homes for the young. Never release them.$t$,
  $j${"method": "Egg layer: the male drops sperm packets and the female picks them up", "sexing": "Adult males have a clearly swollen area behind the back legs; females are rounder and flatter there", "group": "One unrelated, full-grown male and female", "breeding_tank": "40 gallons or more, cool, with rough slate or flat stones and plants for the eggs", "conditioning": "Several weeks of earthworms and good pellets", "trigger": "Cooler water and changing day length, usually late winter to spring; a cool water change can set it off", "spawn": "Hundreds of eggs, sometimes more than 1,000", "eggs": "Hatch in about 2 to 3 weeks, sooner in warmer water", "fry": "Live on the yolk for about 2 days after hatching", "first_foods": "Live newly hatched brine shrimp, tiny daphnia and microworms", "grow_out": "Front legs grow first, then back legs; they can be kept like small adults once all four are in", "parents": "No care; adults eat eggs and young"}$j$::jsonb,
  $j$[{"heading": "Before you start", "text": "Axolotls aren't legal everywhere. California, for one, doesn't allow them as pets, and some other states ban them or ask for a permit. Check your state's current rules first.\n\nPlan for the numbers. A single spawn can mean hundreds of young that need daily live food, clean water and, in time, homes. Many breeders keep only a small share of the eggs and freeze the rest on the first day or two, before they develop.\n\nDon't breed brother and sister, or animals of unknown history."}, {"heading": "Setting up the breeding tank", "text": "Use the everyday setup: at least {{tank}} gallons, {{temp}}°F, pH {{ph}} and gentle flow. Axolotls suffer in warm water, so never heat the tank to push them.\n\nPut in a few pieces of rough slate or flat stone, because the male needs a surface his sperm packets can stick to. Add live or plastic plants for the female to lay eggs on. A bare bottom or fine sand is safest, since they swallow gravel."}, {"heading": "Choosing a pair", "text": "Wait until both are full grown and in good weight. They can mature before they are a year old, but breeding is hard on a female, so many keepers wait until she is about 18 months.\n\nFrom above, an adult male has an obvious swelling just behind the back legs. A female has little or none there and is rounder in the body. Feed both well on earthworms and quality pellets for several weeks first."}, {"heading": "Courtship and laying", "text": "Breeding usually happens in late winter and spring. A partial water change with cooler water can set it off at other times.\n\nThe male nudges the female, then leads her around the tank while he drops small, cone-shaped packets of sperm. She walks over them and picks them up. Egg laying starts about 12 to 72 hours later. She places the eggs one by one on plants and decor over a day or two.\n\nTake the adults out, or move the eggs, once she has finished. They eat their own eggs. Then keep the male and female apart for several months so she can recover."}, {"heading": "Hatching the eggs", "text": "Keep the eggs in clean, dechlorinated water with gentle aeration. Remove any that turn white or fuzzy.\n\nTemperature sets the pace. About two weeks is common at around 68°F, and it takes longer in cooler water. You can watch the embryo change from a round dot to a tiny larva with gills."}, {"heading": "Raising the larvae", "text": "For about the first two days they live on their yolk and don't eat. After that they only snap at food that moves, so live food is a must.\n\n- Days 3 to 14: live newly hatched brine shrimp once or twice a day.\n- Weeks 3 to 5: brine shrimp and small live daphnia, in bigger portions.\n- Once the front legs work: add chopped blackworms and thawed bloodworms.\n- Once all four legs are in: small pellets and chopped earthworms.\n\nChange most of the water every day, because uneaten shrimp foul it quickly. Split them into more containers as they grow."}, {"heading": "Growing out", "text": "Young axolotls bite at anything that moves, including each other. Lost toes and gills usually grow back, but bites can also kill. Lower numbers per tub, regular feeding and sorting by size all help. Biting eases as they grow.\n\nWait until they are about 3 inches long, have all four legs and eat non-living food before they go to new homes."}, {"heading": "Common mistakes", "text": "- Breeding before you have homes for the young.\n- Keeping every egg.\n- Heating the water to speed things up.\n- Leaving the pair together, so the female lays again too soon.\n- Running out of live food in the first two weeks."}]$j$::jsonb,
  $j$[{"q": "How many eggs do axolotls lay?", "a": "Usually hundreds, and sometimes more than 1,000 from one female."}, {"q": "How long do axolotl eggs take to hatch?", "a": "About two weeks at around 68°F, and longer in cooler water."}, {"q": "What do baby axolotls eat?", "a": "Live food that moves, starting about two days after hatching. Newly hatched brine shrimp is the standard first food."}, {"q": "What should I do with extra axolotl eggs?", "a": "Freeze the ones you can't raise in the first day or two, before they develop. Never put eggs or animals into a pond or stream."}, {"q": "Is it legal to breed axolotls?", "a": "It depends on your state. California doesn't allow them as pets, and some other states ban them or require a permit. Check your state's current rules."}]$j$::jsonb,
  false, $t$Fact-check confidence: high for the biology, check the legal line.

Sources: Reptiles Magazine (cool water trigger, laying 12 to 72 hours later, up to 1,500 eggs, about 15 days at 72F, yolk for about 48 hours, foods, biting), San Diego Zoo axolotl fact sheet (up to 12 sperm packets, about 2 weeks at 20C, 3 to 4 weeks reported), University of Kentucky Ambystoma center (live brine shrimp, water changes).

Worth confirming:
- Axolotls are not legal as pets in California. The guide says so. Rules in other states change, so it names no others.
- 18 months for females and 3 inches for rehoming are common keeper advice, not hard rules.$t$, now(), 0
where exists (select 1 from public.species where slug = 'axolotl')
  and not exists (select 1 from public.breeding_guides where species_slug = 'axolotl' or slug = 'axolotl');

-- Check: should say 15, 7 and 4.
select
  (select count(*) from public.events where slug in ('greenwater-fish-swap-tinley-park-jan-2027','nj-frag-fest-flemington-jan-2027','gcca-fish-swap-northbrook-jan-2027','silicon-valley-coral-show-sunnyvale-jan-2027','sacramento-coral-show-jan-2027','michigan-coral-expo-lansing-jan-2027','florida-frag-swap-lakeland-feb-2027','gcca-fish-swap-northbrook-feb-2027','atlanta-spring-fish-swap-marietta-mar-2027','burlington-aquarium-expo-mar-2027','fin-dig-sacramento-apr-2027','gcca-fish-swap-northbrook-apr-2027','atlanta-spring-auction-marietta-apr-2027','portland-coral-show-beaverton-apr-2027','sacramento-coral-show-may-2027')) as events_added,
  (select count(*) from public.species where slug in ('keyhole-cichlid','rainbow-shark','demasoni-cichlid','celestial-eye-goldfish','african-butterfly-fish','red-devil-cichlid','golden-wonder-killifish') and body like '%## %') as species_updated,
  (select count(*) from public.breeding_guides where slug in ('candy-cane-tetra','starlight-bristlenose-pleco','vampire-crab','axolotl')) as guide_drafts;
