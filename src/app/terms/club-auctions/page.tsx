import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CLUB_AUCTION_TERMS_VERSION, PLATFORM_FEE_BPS } from "@/lib/auctions/shared";

export const metadata: Metadata = {
  title: "Club Auction Terms",
  description: "The terms a club agrees to before running online auctions on Underground Aquarium.",
  alternates: { canonical: "/terms/club-auctions" },
};

const UPDATED = "December 16, 2026";
const FEE = `${PLATFORM_FEE_BPS / 100}%`;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-2xl text-emerald-400">{title}</h2>
      {children}
    </section>
  );
}
const List = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-1.5 pl-5 text-ocean-300">{children}</ul>;
const Strong = ({ children }: { children: ReactNode }) => <span className="font-semibold text-white">{children}</span>;

export default function ClubAuctionTermsPage() {
  return (
    <main className="min-h-screen px-6 pb-20 pt-24">
      <div className="mx-auto max-w-2xl">
        <p className="mb-2 text-sm font-medium uppercase tracking-wider text-emerald-400">Legal</p>
        <h1 className="mb-2 font-display text-3xl text-white sm:text-4xl">Club Auction Terms</h1>
        <p className="mb-8 text-sm text-ocean-400">
          Last updated: {UPDATED} (version {CLUB_AUCTION_TERMS_VERSION})
        </p>

        <div className="mb-10 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-5 text-sm leading-relaxed text-ocean-200">
          <p className="mb-2 font-semibold text-emerald-200">The short version</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Your club is the seller. Buyers pay your club directly through your club&apos;s own Stripe account.</li>
            <li>
              <Strong>One fee: {FEE} of each sale, card processing included.</Strong> It comes out automatically when the
              buyer pays. There&apos;s no monthly charge.
            </li>
            <li>Your club handles refunds, disputes, pickup, taxes and following the law for what it sells.</li>
            <li>Underground Aquarium provides the software. We aren&apos;t the seller and we don&apos;t hold your money.</li>
          </ul>
        </div>

        <div className="space-y-8 leading-relaxed text-ocean-200">
          <p>
            These Club Auction Terms add to our{" "}
            <Link href="/terms" className="text-white underline">
              Terms of Service
            </Link>
            , which still apply, including how disputes are handled. They apply to any club that runs an online auction
            on Underground Aquarium (&quot;we&quot;, &quot;us&quot;). &quot;Your club&quot; means the club and the
            people who run it. The person who agrees to these terms confirms they have the right to agree for the club.
          </p>

          <Section title="1. Who sells and who pays">
            <List>
              <li>
                Your club is the seller of every lot in its auctions, together with the member who listed it. Buyers pay
                your club, not us.
              </li>
              <li>
                Payments go through your club&apos;s own Stripe account. Your club must keep that account in good standing
                and follow Stripe&apos;s own terms. Stripe, not us, moves the money to your club&apos;s bank.
              </li>
              <li>We provide the auction software and the page. We are not a party to any sale.</li>
            </List>
          </Section>

          <Section title={`2. The ${FEE} fee`}>
            <List>
              <li>
                <Strong>Each card sale has one fee of {FEE} of the amount paid.</Strong> That {FEE} covers both card
                processing and our service. It is taken automatically when the buyer pays, so your club receives the
                rest.
              </li>
              <li>
                On very small payments (around $5 or less), the card network&apos;s minimum charge can make the total a
                little more than {FEE}.
              </li>
              <li>
                The fee is earned when a buyer pays and is not returned if your club later refunds the buyer, cancels a
                sale, or loses a chargeback.
              </li>
              <li>
                Each auction keeps the fee that applied when it was created. If we change the fee, we&apos;ll tell your
                club at least 30 days before it applies to new auctions.
              </li>
              <li>
                Membership dues your club collects through the same Stripe account have no Underground Aquarium fee (Stripe
                still charges its normal card fee on them). Running a club page, posting, events, check-ins and
                leaderboards stay free.
              </li>
            </List>
          </Section>

          <Section title="3. Refunds, disputes and chargebacks">
            <List>
              <li>
                Your club handles refunds, complaints, no-shows and disagreements between buyers and sellers, by its own
                rules.
              </li>
              <li>
                Chargebacks and card disputes are made against your club&apos;s Stripe account. Your club responds to
                them and covers any amounts and fees Stripe charges for them.
              </li>
              <li>We don&apos;t step in to resolve disputes, though we may help with records of bids and payments.</li>
            </List>
          </Section>

          <Section title="4. What your club is responsible for">
            <List>
              <li>
                <Strong>Following the law for what is sold</Strong>, including rules on live animals and plants, species
                that are banned or need a permit in your state, shipping, and selling to minors.
              </li>
              <li>
                <Strong>Taxes.</Strong> Your club handles any sales tax, seller&apos;s permits, and tax reporting for its
                sales. If a law requires us to collect or report tax on your club&apos;s sales, we may add it at checkout
                or share the needed sales records, and we&apos;ll tell your club first.
              </li>
              <li>
                <Strong>Raffles and gaming.</Strong> Auctions here are not raffles. Your club is responsible for following
                its state&apos;s rules for any raffle it holds.
              </li>
              <li>
                Accurate listings, fair auction rules, getting lots to winners as promised, and the welfare of animals
                while in your club&apos;s care.
              </li>
              <li>Settling up with the members who sold lots, by your club&apos;s own split.</li>
            </List>
          </Section>

          <Section title="5. How auctions work here">
            <List>
              <li>
                Bids are max bids. The site bids for the buyer up to their max. A bid near the end adds a short extension,
                as shown on the auction.
              </li>
              <li>
                Winners have 48 hours to pay by card. Unpaid wins are cancelled automatically, and officers can cancel or
                reopen a win.
              </li>
              <li>
                Our records of bids, times and payments decide who won and what was paid, unless there is a clear error,
                which we&apos;ll fix.
              </li>
            </List>
          </Section>

          <Section title="6. Our rights">
            <List>
              <li>
                We may remove lots or auctions, or pause a club&apos;s auctions, that break the law, these terms or our
                Terms of Service, or that put buyers at risk.
              </li>
              <li>We may change or stop auction features. Lots already paid for aren&apos;t affected.</li>
              <li>We may update these terms. A new version must be agreed to before your club starts a new auction.</li>
            </List>
          </Section>

          <Section title="7. Limits on our responsibility">
            <List>
              <li>
                The auction software is provided as is. We work to keep it running and accurate, but we don&apos;t promise
                it will never have errors or downtime.
              </li>
              <li>
                To the extent the law allows, we aren&apos;t responsible for losses from sales between your club, its
                members and buyers, including the condition, health or legality of anything sold, and our total
                responsibility to your club is limited to the fees we earned from your club in the 12 months before the
                claim.
              </li>
              <li>
                Your club agrees to cover our reasonable costs if a claim is brought against us because of your
                club&apos;s sales, listings or breaking these terms.
              </li>
            </List>
          </Section>

          <Section title="8. Agreeing">
            <p className="text-ocean-300">
              An owner or admin of your club agrees to these terms for the club by ticking the box before connecting
              Stripe. We keep a record of who agreed, when, and to which version. Questions? Message us from the{" "}
              <Link href="/help" className="text-white underline">
                Help Center
              </Link>
              .
            </p>
          </Section>
        </div>
      </div>
    </main>
  );
}
