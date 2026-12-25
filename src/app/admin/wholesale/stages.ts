// In its own file because the page (server) and the row (browser) both read it, and the server
// can't read a list out of a "use client" file.
export const STAGES = [
  { key: "prospect", label: "Prospect" },
  { key: "contacted", label: "Contacted" },
  { key: "signed", label: "Signed" },
  { key: "not_interested", label: "Not interested" },
] as const;
