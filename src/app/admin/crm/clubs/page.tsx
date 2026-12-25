import type { Metadata } from "next";
import ContactList, { type ListParams } from "../ContactList";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · CRM · Clubs" };
export const dynamic = "force-dynamic";

export default async function CrmClubs({ searchParams }: { searchParams: Promise<ListParams> }) {
  await requireAdmin();
  return <ContactList kind="club" params={await searchParams} />;
}
