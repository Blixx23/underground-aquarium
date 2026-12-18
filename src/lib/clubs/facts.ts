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
