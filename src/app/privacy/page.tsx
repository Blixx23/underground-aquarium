import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Underground Aquarium collects, uses, and protects your data.",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen pt-24 pb-20 px-6">
      <div className="max-w-2xl mx-auto">
        <p className="text-emerald-400 text-sm font-medium uppercase tracking-wider mb-2">
          Legal
        </p>
        <h1 className="font-display text-3xl sm:text-4xl text-white mb-2">
          Privacy Policy
        </h1>
        <p className="text-ocean-400 text-sm mb-10">Last updated: December 23, 2026</p>

        <div className="space-y-8 text-ocean-200 leading-relaxed">
          <section className="space-y-3">
            <p>
              This Privacy Policy explains how Underground Aquarium
              (&ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;) collects,
              uses, and shares information when you use our website, free
              classifieds, and community features (the &ldquo;Service&rdquo;). By using the
              Service, you agree to this policy and to our{" "}
              <Link href="/terms" className="text-white hover:underline">
                Terms of Service
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">
              Who can use the Service
            </h2>
            <p>
              Underground Aquarium is for people 13 and older. Members under 18
              need a parent or guardian&apos;s permission. We ask new members for
              their birth year once; it is kept private, never shown on a
              profile, and used only to set which features are open to them. We
              do not knowingly collect personal information from anyone under
              13. If we learn that we have, we will delete it.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">
              Information we collect
            </h2>
            <p>
              <span className="text-white">Information you give us.</span> When
              you create an account we collect your email, username, and password
              (passwords are stored in hashed form by our authentication
              provider). You may add profile details such as a display name, bio,
              location, and website. We also collect the content you create:
              listings and photos, tanks, reviews, Society records, forum posts,
              and messages.
            </p>
            <p>
              <span className="text-white">Signing in with Google.</span> If
              you choose &ldquo;Continue with Google,&rdquo; Google shares your
              name, email address, and profile photo with us so we can create
              or sign in to your account. We never see your Google password.
              If you sign up with an email and password instead, Google is not
              involved.
            </p>
            <p>
              <span className="text-white">Signing in with Apple.</span> If
              you choose &ldquo;Continue with Apple,&rdquo; Apple shares your
              name (the first time only) and an email address with us. If you
              choose Apple&apos;s &ldquo;Hide My Email,&rdquo; we receive a
              private relay address that forwards to you, and we never see
              your real one. We never see your Apple password.
            </p>
            <p>
              <span className="text-white">The iPhone app.</span> The app shows
              this same site, so everything in this policy applies to it. If
              you turn on notifications, your phone gives us a push token, a
              random code Apple uses to deliver notifications to that phone. We
              store it with your account only to send you the notifications you
              see in your bell, and we delete it when you sign out or turn
              notifications off. You can turn notifications off at any time in
              your iPhone&apos;s Settings.
            </p>
            <p>
              <span className="text-white">Listing information.</span> When you
              post a classified ad we store what you put in it: the title,
              description, photos, price, the metro area you chose, and any
              contact details you chose to display. Your ads and your messages
              are yours; your email address is never shown on a listing unless
              you tick the box asking us to show it.
            </p>
            <p>
              <span className="text-white">Payment information.</span> We do not
              process payments for listings and never see your card details.
              Deals are settled directly between the two people involved. If
              you pay Society dues, that payment is handled by Stripe under
              their own privacy policy, and we do not store your full card
              number.
            </p>
            <p>
              <span className="text-white">Society membership.</span> If you
              join the Underground Aquarium Society, contact details you provide
              (such as name, email, and phone) are visible to Society officers
              so they can manage the roster and your award entries.
            </p>
            <p>
              <span className="text-white">Location information.</span> To power
              features like &ldquo;near me&rdquo; events and store discovery, we
              convert addresses you provide into approximate coordinates using a
              geocoding service (OpenStreetMap&apos;s Nominatim). When you tap
              &ldquo;Use my location&rdquo;, your position is used on your device to
              find what&apos;s nearby. Your device keeps a rounded copy of that area
              (about half a mile, never your exact spot) so we can use it again if
              location is unavailable later. It stays on your device; we don&apos;t
              receive or store it. Clearing your browser or app data removes it.
            </p>
            <p>
              <span className="text-white">Information collected
              automatically.</span> Like most websites, we and our hosting
              providers automatically receive technical data such as your device
              and browser type, IP address, and basic usage logs, and we use
              cookies needed to keep you signed in.
            </p>
            <p>
              <span className="text-white">Page statistics.</span> We use
              Vercel Analytics to count page visits so we can see which parts
              of the site people use. These statistics are anonymous: they do
              not use cookies, and they are not tied to your account or used to
              follow you around other websites.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">
              How we use information
            </h2>
            <p>We use the information we collect to:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-ocean-300">
              <li>provide, operate, and improve the Service;</li>
              <li>
                deliver messages between members about a listing;
              </li>
              <li>
                send account and service messages, such as sign-in links,
                replies to your listings, and Society membership notices;
              </li>
              <li>run community features like profiles, the Society, and events;</li>
              <li>
                keep the Service safe by detecting and preventing fraud, abuse, and
                violations of our Terms; and
              </li>
              <li>comply with legal obligations.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">
              How we share information
            </h2>
            <p>
              <span className="text-white">Service providers.</span> We share data
              with the providers that run our platform, only as needed to operate
              the Service: Supabase (database, accounts, and storage), Resend
              (email delivery), Vercel (hosting and anonymous page statistics),
              OpenStreetMap&apos;s Nominatim (geocoding), Google (only when you
              choose to sign in with Google), Apple (only when you choose to
              sign in with Apple, and to deliver notifications in the iPhone
              app), Stripe (Society dues payments), and Anthropic (AI checks of
              photos and species requests sent in for the species library).
            </p>
            <p>
              <span className="text-white">Other users.</span> Some information is
              public by design: your profile, listings, store pages, and
              community posts can be seen by others. When you message someone
              about a listing, they see your username and what you write.
              Classifieds have no checkout, so we never pass a shipping address
              to anyone. Any details you share to arrange a pickup are up to
              you.
            </p>
            <p>
              <span className="text-white">Legal and safety.</span> We may
              disclose information if required by law or to protect the rights,
              safety, or property of our users, the public, or Underground
              Aquarium.
            </p>
            <p>
              <span className="text-white">Business transfers.</span> If we are
              involved in a merger, acquisition, or sale of assets, information may
              be transferred as part of that deal.
            </p>
            <p>
              <span className="text-white">We do not sell your personal
              information</span> or share it for cross-context behavioral
              advertising.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">
              Cookies
            </h2>
            <p>
              We use cookies that are necessary to sign you in and keep your
              session active. We do not use advertising cookies, and our page
              statistics (Vercel Analytics) work without cookies. If we ever add
              non-essential cookies, we will update this policy and provide
              choices where required.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">
              How long we keep information
            </h2>
            <p>
              We keep your information for as long as your account is active and
              as needed to provide the Service. We may retain certain records,
              such as Society dues records, for longer when needed
              for legal, tax, accounting, or fraud-prevention purposes, even after
              a listing or account is removed.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">
              Your choices and rights
            </h2>
            <p>
              You can review and update much of your information in your account
              settings, and you can request to access, correct, delete, or receive
              a copy of your personal information by emailing us. Depending on
              where you live, you may have additional rights under laws such as the
              California Consumer Privacy Act, including the right to know what we
              collect, to delete it, to correct it, and not to be discriminated
              against for exercising your rights. We will verify and respond to
              requests as the law requires.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">Security</h2>
            <p>
              We protect your information with measures such as encrypted
              connections (HTTPS), access controls at the database level, and
              limiting who can reach your data. No method of transmission or
              storage is completely secure, so we cannot guarantee absolute
              security, but we work to protect your information and to respond
              appropriately if a problem occurs.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">
              Third-party links
            </h2>
            <p>
              The Service may link to third-party sites and services we do not
              control. Their privacy practices are governed by their own policies,
              and we encourage you to review them.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">
              Changes to this policy
            </h2>
            <p>
              We may update this Privacy Policy from time to time. When we do, we
              will revise the &ldquo;last updated&rdquo; date above and, for
              material changes, provide additional notice. Continued use of the
              Service after changes take effect means you accept the updated
              policy.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-2xl text-emerald-400">Contact</h2>
            <p>
              Questions or requests about your privacy? Email us at{" "}
              <span className="text-white">support@undergroundaquarium.com</span>.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
