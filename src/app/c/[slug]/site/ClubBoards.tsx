import Link from "next/link";
import { Trophy } from "lucide-react";
import Avatar from "@/components/profile/Avatar";
import { formatScore, type Board } from "@/lib/clubs/boards";
import { CLUB_CARD } from "@/lib/clubs/ui";

/** The club's own leaderboards, shown as highlight cards on the club page. */

const CARD = CLUB_CARD;
const MEDAL = ["text-amber-300", "text-ocean-200", "text-amber-600"];

export default function ClubBoards({ boards }: { boards: Board[] }) {
  const shown = boards.filter((b) => b.entries.length > 0);
  if (shown.length === 0) return null;
  return (
    <div className={`grid gap-5 ${shown.length > 1 ? "sm:grid-cols-2" : ""}`}>
      {shown.map((b) => (
        <section key={b.id} className={`${CARD} p-5`}>
          <h2 className="flex items-center gap-2 font-serif font-semibold text-lg text-white">
            <Trophy className="h-4 w-4 text-amber-300" /> {b.title}
          </h2>
          {b.description && <p className="mt-1 text-sm text-ocean-400">{b.description}</p>}
          <ol className="mt-4 space-y-3">
            {b.entries.slice(0, 10).map((e, i) => {
              const nameEl = e.username ? (
                <Link href={`/u/${e.username}`} className="truncate text-white hover:underline">
                  {e.name}
                </Link>
              ) : (
                <span className="truncate text-white">{e.name}</span>
              );
              const hasNumber = e.score !== null;
              return (
                <li key={e.id} className="flex items-start gap-3">
                  {b.sortBy === "score" && (
                    <span className={`w-5 shrink-0 pt-1 text-right text-sm font-semibold ${MEDAL.at(i) ?? "text-ocean-500"}`}>
                      {i + 1}
                    </span>
                  )}
                  <Avatar name={e.name} src={e.avatarUrl} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      {nameEl}
                      {e.scoreText && <span className="shrink-0 text-xs text-amber-200">{e.scoreText}</span>}
                    </div>
                    {e.note && <p className="text-xs text-ocean-400">{e.note}</p>}
                  </div>
                  {hasNumber && (
                    <span className="shrink-0 pt-0.5 text-sm font-medium text-emerald-300">
                      {formatScore(e.score)}
                      {b.scoreLabel ? <span className="ml-1 text-xs font-normal text-ocean-400">{b.scoreLabel}</span> : null}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          {b.entries.length > 10 && (
            <p className="mt-3 text-xs text-ocean-500">Top 10 of {b.entries.length}.</p>
          )}
        </section>
      ))}
    </div>
  );
}
