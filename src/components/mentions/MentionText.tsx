import Link from "next/link";
import { splitMentions } from "@/lib/mentions";
import { splitLinks } from "@/lib/links/types";

/** Plain text with every @username linked to that member and every web address clickable. */
export default function MentionText({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return (
    <>
      {splitMentions(text).map((part, i) =>
        "handle" in part ? (
          <Link
            key={i}
            href={`/u/${part.handle}`}
            className="font-medium text-sky-300 hover:text-sky-200 hover:underline"
          >
            @{part.handle}
          </Link>
        ) : (
          splitLinks(part.text).map((p, j) =>
            "url" in p ? (
              <a
                key={`${i}-${j}`}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className="break-all font-medium text-sky-300 hover:text-sky-200 hover:underline"
              >
                {p.url.replace(/^https?:\/\/(www\.)?/, "")}
              </a>
            ) : (
              <span key={`${i}-${j}`}>{p.text}</span>
            )
          )
        )
      )}
    </>
  );
}
