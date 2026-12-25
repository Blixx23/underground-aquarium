import { createClient } from "@/lib/supabase/server";
import GlossaryQueue, { type PendingTerm } from "./GlossaryQueue";

/** Glossary terms members suggested. */
export default async function GlossaryWaiting() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("pending_glossary_suggestions");
  return <GlossaryQueue initial={(data ?? []) as PendingTerm[]} />;
}
