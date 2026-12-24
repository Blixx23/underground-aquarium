/** Why a member's deal review can be reported or removed, and what the reviewer is told if we remove it. */
const OUTRO = "If you think we got this wrong, just reply to this message and we'll take another look.";
const START = "Hi {name}, we removed the review you left for {member}.";

export const DEAL_REVIEW_REASONS: { key: string; label: string; message: string }[] = [
  { key: "fake", label: "Fake, or not what happened", message: `${START} Reviews need to be an honest account of a real deal, and this one didn't look like it was. ${OUTRO}` },
  { key: "abusive", label: "Rude, hateful or harassing", message: `${START} Honest criticism is welcome, but reviews can't include insults, hate or harassment. ${OUTRO}` },
  { key: "personal_info", label: "Shares someone's personal information", message: `${START} It included someone's personal information. ${OUTRO}` },
  { key: "off_topic", label: "Not about the deal", message: `${START} Reviews have to be about the deal itself, and this one wasn't. ${OUTRO}` },
  { key: "spam", label: "Spam or advertising", message: `${START} It looked like spam or advertising. ${OUTRO}` },
  { key: "other", label: "Something else", message: `${START} ${OUTRO}` },
];

export function dealReasonLabel(key: string | null): string {
  return DEAL_REVIEW_REASONS.find((r) => r.key === key)?.label ?? (key || "Other");
}

export function fillDealMessage(key: string, name: string, member: string): string {
  const m = DEAL_REVIEW_REASONS.find((r) => r.key === key)?.message ?? "";
  return m.replace(/\{name\}/g, name).replace(/\{member\}/g, member);
}
