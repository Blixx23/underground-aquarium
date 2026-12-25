import type { Kind } from "./stages";

/**
 * Starting points for a one-to-one email. They're filled in before Chris sees them, so what's in the
 * box is exactly what goes out. House rules: say who you are and what you want first, no pleasantries,
 * no em dashes, sound like a person.
 */
export type Template = { key: string; label: string; subject: string; body: string };

export function templatesFor(kind: Kind, v: { name: string; hi: string; link: string; joined: boolean }): Template[] {
  const hi = v.hi ? `Hi ${v.hi},` : "Hi,";
  const sign = "Chris Lewis\nUnderground Aquarium";
  if (kind === "shop") {
    if (v.joined)
      return [
        {
          key: "help", label: "Help finishing their page", subject: `Your ${v.name} page`,
          body: `${hi}\n\nIt's Chris from Underground Aquarium. Thanks for taking over the ${v.name} page.\n\nIf you want a hand with your hours, photos or first post, reply with what you'd like on there and I'll help you get it up.\n\n${v.link}\n\n${sign}`,
        },
      ];
    return [
      {
        key: "invite", label: "Invite to claim their page", subject: `The ${v.name} page on Underground Aquarium`,
        body: `${hi}\n\nI'm Chris. I run Underground Aquarium, a site where fishkeepers look up local stores. ${v.name} already has a free page on it, and I'd like you to be the one running it.\n\nThis link is just for your shop. Sign in and it's yours once I approve it:\n${v.link}\n\nYou can fix your hours, add photos and post when new fish come in. It doesn't cost anything.\n\n${sign}`,
      },
      {
        key: "follow", label: "Follow up", subject: `Following up on the ${v.name} page`,
        body: `${hi}\n\nIt's Chris from Underground Aquarium. I wrote to you about the free ${v.name} page. Did you get a chance to look at it?\n\nHere's your link again:\n${v.link}\n\nIf someone else there handles this, tell me who and I'll write to them instead.\n\n${sign}`,
      },
    ];
  }
  if (v.joined)
    return [
      {
        key: "setup", label: "Help setting up", subject: `Getting ${v.name} set up`,
        body: `${hi}\n\nIt's Chris from Underground Aquarium. Your club page is up, and I can help you finish it.\n\nThe two things that help most are posting your next meeting and getting a few members on the page. You can do both here:\n${v.link}\n\nIf you'd rather send me the details, reply and I'll walk you through it.\n\n${sign}`,
      },
    ];
  return [
    {
      key: "invite", label: "Invite the club", subject: `A free page for ${v.name}`,
      body: `${hi}\n\nI'm Chris, a fishkeeper in Roseville, California. I run Underground Aquarium, and I made a free page for ${v.name} that I'd like your club to have.\n\nYou can post meetings, sign up members and run auctions from it. Take a look, and if you want it, one of your officers can claim it here:\n${v.link}\n\nIf I got anything wrong about the club, or you'd rather not be listed, tell me and I'll fix it.\n\n${sign}`,
    },
    {
      key: "follow", label: "Follow up", subject: `Following up on the ${v.name} page`,
      body: `${hi}\n\nIt's Chris from Underground Aquarium. I wrote about a free page for ${v.name}. Is this something your club would use?\n\n${v.link}\n\nIf there's a better person to ask, let me know who.\n\n${sign}`,
    },
  ];
}
