/**
 * Meeting details for clubs that haven't claimed their page yet, keyed by known_clubs slug.
 *
 * Accuracy rules (Chris, Dec 2026: "make sure we are not posting wrong information"):
 *  - Only what the club itself publishes (its website, or its own social pages). Never a forum,
 *    an old directory or a guess. Leave a field out when it isn't confirmed.
 *  - `checked` is the day someone compared it with the source. After a year the details stop
 *    showing, and the page drops out of Google, until they're checked again.
 *  - Our own words, and no names, phone numbers or emails of club members.
 *  - `source` is a note for us. It never shows on the site (no outside links).
 */
export type ClubFacts = {
  /** When they meet, with any "usually" the club uses. */
  meets?: string;
  /** A public venue. For clubs that meet in members' homes, say so; never an address. */
  where?: string;
  /** Set only for a public venue, for search engines. */
  venue?: { name: string; street?: string; city: string; zip?: string };
  cost?: string;
  visitors?: string;
  /** What to expect, in a sentence or two. */
  about: string;
  checked: string;
  source: string;
};

const FACTS: Record<string, ClubFacts> = {
  // California
  "sacramento-aquarium-society": {
    meets: "Usually the first Saturday of the month, from 3 pm. Some months move to the second Saturday.",
    where: "Mountain Mike's Pizza, 2220 Gold Springs Court, Gold River, CA 95670",
    venue: { name: "Mountain Mike's Pizza", street: "2220 Gold Springs Court", city: "Gold River", zip: "95670" },
    cost: "Membership is $20 a year.",
    about:
      "Most meetings start with a guest speaker, then move on to the club's monthly auction. There's a raffle too. In September 2026 a Mega Auction took the place of the speaker.",
    checked: "2026-12-18",
    source: "sacramentoaquariumsociety.com event pages Feb to Dec 2026, /membership",
  },
  "san-francisco-aquarium-society": {
    meets: "Usually the first Friday of the month at 7 pm. Doors open at 6:30 pm.",
    where: "St. Francis Episcopal Church parish hall, 399 San Fernando Way, San Francisco, CA 94127",
    venue: { name: "St. Francis Episcopal Church", street: "399 San Fernando Way", city: "San Francisco", zip: "94127" },
    cost: "Meetings are free. Membership is $24 for the calendar year.",
    visitors: "Open to everyone. You don't have to be a member to bid in the auction.",
    about: "A talk on some part of the hobby, followed by a live auction.",
    checked: "2026-12-18",
    source: "sanfranciscoaquariumsociety.org /meetings-1, /map-1, /membership-1",
  },
  "san-diego-tropical-fish-society": {
    meets: "The second Sunday of the month. Doors open at 5:30 pm.",
    where: "Casa del Prado, Room 101, Balboa Park, San Diego",
    venue: { name: "Casa del Prado, Balboa Park", city: "San Diego" },
    visitors: "Guests who are thinking about joining are welcome.",
    about: "A freshwater club dating back to 1948. A typical night has a small auction, a guest speaker, time to chat and a raffle.",
    checked: "2026-12-18",
    source: "sdtfs.org /meetings-events/general-meeting, /about-us",
  },
  "pacific-coast-cichlid-association": {
    meets: "The second Saturday of the month.",
    where: "Parktown Pizza Company, Willow Glen, San Jose",
    venue: { name: "Parktown Pizza Company, Willow Glen", city: "San Jose" },
    about: "A club for cichlid keepers, with a monthly general meeting and guest speakers.",
    checked: "2026-12-18",
    source: "cichlidworld.com home page (July 2026 meeting listed)",
  },
  "californias-organization-of-aquatic-show-tropicals": {
    meets: "Usually the first Sunday of the month, noon to 4 pm. Holidays and hall bookings can move it.",
    where: "Fountain Valley Senior Center, 17967 Bushard Street, Fountain Valley, CA 92708",
    venue: { name: "Fountain Valley Senior Center", street: "17967 Bushard Street", city: "Fountain Valley", zip: "92708" },
    visitors: "Guests are welcome, from first-time fishkeepers to longtime breeders.",
    about:
      "Better known as COAST. Meetings include an auction of items brought in by members and sponsors. The club also put on the AquaSwap event in 2026.",
    checked: "2026-12-18",
    source: "coastfishclub.com /home/meeting-info, /aquaswap-2026; youtube.com/@COASTFISHCLUB",
  },
  "camellia-koi-club": {
    meets: "Usually the last Sunday of the month at 1 pm.",
    where: "Hosted by members in the Sacramento area, so check with the club for the place.",
    cost: "Membership is $30 for the calendar year and covers your whole household.",
    visitors: "You can come to one or two meetings before you join.",
    about:
      "The host usually says a little about their pond, then there's a short class on something like koi health or building a pond. The club also has koi health advisors and an annual koi auction.",
    checked: "2026-12-18",
    source: "camelliakoi.org /upcoming-events, /join",
  },
  "koi-club-of-san-diego": {
    meets: "Usually the second Sunday of the month.",
    where: "Mostly at members' homes, so the place changes each month.",
    cost: "A family membership is $48 a year.",
    visitors: "Everyone is welcome at meetings.",
    about:
      "Members run from people digging their first pond to experts in water quality and koi health. Topics include choosing young koi, feeding and filtration.",
    checked: "2026-12-18",
    source: "koiclubofsandiego.org home page, /join-us",
  },
  "inland-koi-society": {
    meets: "Monthly. Dates change, so check with the club.",
    where: "At members' homes, so the place changes each month.",
    cost: "Membership is $35 a year and covers your whole family.",
    about: "Each meeting is a chance to tour a member's pond and learn about filtration and koi care. The club started in 1978.",
    checked: "2026-12-18",
    source: "inlandkoisociety.org home page (July 2026 event listed), /Membership, /AboutIKS",
  },
  "southern-california-killi-club": {
    meets: "Usually the fourth Saturday of the month.",
    where: "The place changes around Southern California, often at a member's home.",
    cost: "Free. There's no membership fee.",
    visitors: "Contact the club first and they'll send you an invitation with the address.",
    about: "For people who keep killifish and other wild-type fish, like rainbowfish, livebearers and native fish. Members trade fish and talk fishkeeping.",
    checked: "2026-12-18",
    source: "socalkillie.club home page (Sept and Oct 2026 listed), /meeting-and-auction",
  },
  "bay-area-reefers": {
    meets: "Usually two frag swaps a year. The 2026 swaps were set for April and October.",
    where: "The 2026 swaps were both set for Newark, CA.",
    visitors: "Some swaps are members only and some are open to all.",
    about: "A saltwater club built around trading corals. To join a swap you need at least three different coral frags.",
    checked: "2026-12-18",
    source: "bareefers.org forum: 2026 How Frag Swaps Work, April and October 2026 RSVP threads",
  },
  "southern-california-marine-aquarium-society": {
    meets: "The third Friday of the month at 7 pm.",
    where: "Mostly online over Zoom. The club is based in Orange County.",
    cost: "Membership was $30 for 2026.",
    about: "A saltwater club with guest speakers and members who share coral frags. It founded the Reef-A-Palooza show.",
    checked: "2026-12-18",
    source: "officialscmas.com home page, /about, /membership, /monthlymeetings (May 2026 listed)",
  },
  // New York
  "brooklyn-aquarium-society": {
    meets: "The second Friday of the month at 7:30 pm. No meetings in July or August.",
    where: "New York Aquarium, Education Hall, 610 Surf Avenue, Brooklyn, NY 11224",
    venue: { name: "New York Aquarium, Education Hall", street: "610 Surf Avenue", city: "Brooklyn", zip: "11224" },
    cost: "Meetings are free for members.",
    about: "A freshwater and saltwater club with guest speakers and raffles.",
    checked: "2026-12-18",
    source: "basny.org home page (June 2026 message), /membership, /about-contacts/directions",
  },
  "greater-city-aquarium-society": {
    meets: "The first Wednesday of the month at 7:30 pm. No meetings in January or February.",
    where: "Alley Pond Environmental Center, Queens",
    venue: { name: "Alley Pond Environmental Center", city: "Queens" },
    cost: "Membership is $30 a year for one person or a family.",
    about: "Founded in 1922. Members can enter the monthly bowl show, and the club puts out its own magazine, Modern Aquarium.",
    checked: "2026-12-18",
    source: "greatercity.net home page, /meetings.html",
  },
  "long-island-aquarium-society": {
    meets: "The third Friday of the month. No meetings in July or August.",
    where: "Check with the club for the time and place.",
    about: "Meetings usually open with a talk, then a break to chat over snacks, then raffles and an auction of fish and plants.",
    checked: "2026-12-18",
    source: "liasonline.org home page (Sept 2026 meeting listed), /about-lias",
  },
  // Ohio
  "ohio-cichlid-association": {
    meets: "The first Friday of the month at 8 pm. No meeting in July.",
    where: "Middleburg Heights Community Center, 16000 East Bagley Road, Middleburg Heights, OH 44130",
    venue: { name: "Middleburg Heights Community Center", street: "16000 East Bagley Road", city: "Middleburg Heights", zip: "44130" },
    visitors: "Guests are always welcome. You don't have to be a member.",
    about: "Meetings usually begin with a talk on cichlids or something related. The club also runs a yearly convention, the OCA Extravaganza.",
    checked: "2026-12-18",
    source: "ohiocichlid.com /meetings/meeting-information",
  },
  "columbus-area-fish-enthusiasts": {
    meets: "Swaps and auctions through the year, plus some club meetings. Check with the club for dates.",
    where: "The 2026 fall auction and winter swap were set for the Franklin County Fairgrounds in Hilliard. In-person meetings are at the Columbus Metropolitan Library, 96 S. Grant Avenue.",
    cost: "Membership is $15 a year for one person or $20 for a family.",
    visitors: "Swaps are $5 for non-members and free for members.",
    about: "Known as CAFE. A club for fish, plants and aquarium invertebrates, open to beginners and longtime keepers.",
    checked: "2026-12-18",
    source: "columbusfishclub.org home page, /join, /events/swap-rules, /events/auction, /events/speaker-information",
  },
  "greater-akron-aquarium-society": {
    meets: "The second Friday of the month, usually at 8 pm.",
    where: "Ritchie Memorial Shelter House, 109 West Avenue, Tallmadge, OH",
    venue: { name: "Ritchie Memorial Shelter House", street: "109 West Avenue", city: "Tallmadge" },
    cost: "Meetings are free.",
    visitors: "Open to the public, all ages. No need to RSVP.",
    about: "Formed in 1952. A typical meeting has a speaker, a raffle, a judged bowl show, a mini auction and refreshments.",
    checked: "2026-12-18",
    source: "akronfishclub.com home page (Aug 2026 listed), /about, 2026 calendar",
  },
  // Michigan
  "motor-city-aquarium-society": {
    meets: "The second Thursday of most months.",
    where: "16650 E. 14 Mile Road, Fraser, MI 48026",
    about: "A Detroit-area club that also runs a winter auction.",
    checked: "2026-12-18",
    source: "motorcityaquariumsociety.com home page (its older /meetings.html still shows a 2022 place)",
  },
  "grand-valley-aquarium-club": {
    meets: "The second Saturday of the month at 6 pm, doors at 5:30 pm. July and December are members-only parties.",
    where: "Adventure Point, 3213 Walker Ave NW, Grand Rapids, MI 49544",
    venue: { name: "Adventure Point", street: "3213 Walker Ave NW", city: "Grand Rapids", zip: "49544" },
    about: "A freshwater club. Nights start with time to socialize, then club business and a program, which might be a local member, a video or a well-known speaker.",
    checked: "2026-12-18",
    source: "gvaquariumclub.org home page, /meetings, /about-1",
  },
  // Maryland / DC
  "greater-washington-aquatic-plant-association-gwapa": {
    meets: "Most months, often on a Saturday at 1 pm. Dates change, so check with the club.",
    where: "The place changes around the Washington DC area. Early 2026 meetings included Annandale and Alexandria, VA.",
    visitors: "You're welcome to come to a meeting before you join.",
    about: "A club for planted tanks and aquascaping, for beginners too. There's a small plant auction at every regular meeting.",
    checked: "2026-12-18",
    source: "gwapa.org 2026 meeting posts (Jan, Mar, Apr, June), /join, /auctions",
  },
  "capital-cichlid-association": {
    meets: "Monthly on a Saturday. The 2026 meetings we checked were all on the second Saturday.",
    where: "Usually a school in the Silver Spring, MD area. It moved between two schools in 2026, so check before you go.",
    about: "Meetings have a guest speaker, a raffle, a mini auction and time to socialize.",
    checked: "2026-12-18",
    source: "capitalcichlids.org home page and meeting threads, Jan to Nov 2026",
  },
  "aquarist-society-of-central-maryland": {
    meets: "Planned for the third Sunday of the month. Check with the club for the next date.",
    where: "Monument City Brewing Company, 1 N Haven Street, Baltimore, MD 21224",
    venue: { name: "Monument City Brewing Company", street: "1 N Haven Street", city: "Baltimore", zip: "21224" },
    about: "A newer club for every side of the hobby: fresh and saltwater fish, plants, shrimp, ponds and more. It held its first meeting in May 2024.",
    checked: "2026-12-18",
    source: "ascmaryland.com home page, /about/history",
  },
  // Massachusetts
  "boston-aquarium-society": {
    meets: "The 2026 meetings we checked were all on the third Monday of the month.",
    where: "At or next to the New England Aquarium in Boston. The room can change, so check with the club.",
    visitors: "Regular meetings aren't limited to members. A few special ones, like the aquarium tour, are.",
    about: "Monthly meetings with a guest speaker, plus a spring auction and a holiday party.",
    checked: "2026-12-18",
    source: "bostonaquariumsociety.org archive and posts, Dec 2025 to June 2026",
  },
  "pioneer-valley-aquarium-society": {
    meets: "The second Wednesday of the month, September through June. Doors open at 6:30 pm and the talk starts at 7 pm.",
    where: "Moose Lodge, 244 Fuller Road, Chicopee, MA 01020",
    venue: { name: "Moose Lodge", street: "244 Fuller Road", city: "Chicopee", zip: "01020" },
    cost: "Meetings are free.",
    visitors: "Open to all hobbyists.",
    about: "Founded in 1957. Each talk is followed by a mini auction.",
    checked: "2026-12-18",
    source: "pvas.club events page (Oct 2026 listed), about page, FAQ (an older /about page still says first Tuesday)",
  },
  "new-england-cichlid-association": {
    meets: "Monthly for most of the year. The day changes, so check with the club.",
    where: "The September 2026 speaker meeting was at the Chicopee Moose Family Center, 244 Fuller Road. Some meetings are at members' homes.",
    cost: "Membership is $25 a year.",
    about: "For cichlid keepers. Expect a speaker or a tour of a member's fish room, food and a mini auction. The club also plans a spring and a fall auction each year.",
    checked: "2026-12-18",
    source: "necichlids.org /events (Sept and Oct 2026), /member, /faq",
  },
  // Washington
  "greater-seattle-aquarium-society": {
    meets: "Usually the second Saturday of the month at 1 pm, September through June. December is a holiday party.",
    where: "Otto Miller Hall, Room 109, Seattle Pacific University. The building sometimes changes, so check before you go.",
    venue: { name: "Otto Miller Hall, Seattle Pacific University", city: "Seattle" },
    visitors: "Non-members are welcome at meetings, free of charge.",
    about: "Founded in 1971. Along with the monthly meetings, the club holds a big plant auction in November and a general auction in April.",
    checked: "2026-12-18",
    source: "gsas.org home page (fall 2026 lineup), /meetings.html, /tour.html",
  },
};

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/** The club's details, or null when we have none or they're too old to trust. */
export function clubFacts(slug: string): ClubFacts | null {
  const f = Object.hasOwn(FACTS, slug) ? FACTS[slug] : undefined;
  if (!f) return null;
  return Date.now() - Date.parse(f.checked) < YEAR_MS ? f : null;
}

/** "December 2026" */
export function checkedLabel(f: ClubFacts): string {
  return new Date(`${f.checked}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** A state page needs this many clubs with real details before Google should see it. */
export const STATE_MIN_FACTS = 3;
