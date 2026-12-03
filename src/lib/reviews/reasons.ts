/**
 * Why a review can be reported or removed. Shared by the Report button on
 * each review and the admin Reviews page. Each reason carries the message the
 * reviewer gets from the Underground Aquarium account when we remove it; the
 * admin can edit it before sending. {name} and {shop} are filled in.
 */
export type ReviewReason = {
  key: string;
  label: string;
  /** Members can pick it on the Report button (some are admin-only). */
  reportable: boolean;
  message: string;
};

const OUTRO = "If you think we got this wrong, just reply to this message and we'll take another look.";

export const REVIEW_REASONS: ReviewReason[] = [
  {
    key: "owner_self",
    label: "Written by the shop's owner or staff",
    reportable: true,
    message:
      "Hi {name}, we removed the review you posted on {shop}. Reviews on Underground Aquarium have to come from customers, and this one came from the account that runs the shop. Your page is still up, and you're welcome to ask happy customers to leave a review themselves. " +
      OUTRO,
  },
  {
    key: "fake",
    label: "Fake, or not a real experience",
    reportable: true,
    message:
      "Hi {name}, we removed the review you posted on {shop}. Reviews need to be about a real visit or purchase, and this one didn't look like it was. " +
      OUTRO,
  },
  {
    key: "conflict",
    label: "Competitor or conflict of interest",
    reportable: true,
    message:
      "Hi {name}, we removed the review you posted on {shop}. Reviews can't come from competitors, employees, or anyone with a stake in the shop, and this one looked like it did. " +
      OUTRO,
  },
  {
    key: "off_topic",
    label: "Not about this shop",
    reportable: true,
    message:
      "Hi {name}, we removed the review you posted on {shop} because it wasn't about the shop itself. Feel free to post it again focused on your own experience there. " +
      OUTRO,
  },
  {
    key: "abusive",
    label: "Rude, hateful or harassing",
    reportable: true,
    message:
      "Hi {name}, we removed the review you posted on {shop}. Honest criticism is welcome, but reviews can't include insults, hate or harassment. You're welcome to post it again without that part. " +
      OUTRO,
  },
  {
    key: "personal_info",
    label: "Shares someone's personal information",
    reportable: true,
    message:
      "Hi {name}, we removed the review you posted on {shop} because it included someone's personal information. You're welcome to post it again without those details. " +
      OUTRO,
  },
  {
    key: "spam",
    label: "Spam or advertising",
    reportable: true,
    message:
      "Hi {name}, we removed the review you posted on {shop} because it looked like spam or advertising. " + OUTRO,
  },
  {
    key: "duplicate",
    label: "Duplicate review",
    reportable: false,
    message:
      "Hi {name}, we removed a duplicate review you posted on {shop}. Your other review is still up. " + OUTRO,
  },
  {
    key: "other",
    label: "Something else",
    reportable: true,
    message: "Hi {name}, we removed the review you posted on {shop}. " + OUTRO,
  },
];

export function reasonLabel(key: string | null | undefined): string {
  return REVIEW_REASONS.find((r) => r.key === key)?.label ?? (key || "Other");
}

export function fillMessage(template: string, name: string, shop: string): string {
  return template.replace(/\{name\}/g, name).replace(/\{shop\}/g, shop);
}
