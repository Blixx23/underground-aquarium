import type { Metadata } from "next";
import ContactList, { type ListParams } from "./ContactList";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · CRM · Shops" };
export const dynamic = "force-dynamic";

export default async function CrmShops({ searchParams }: { searchParams: Promise<ListParams> }) {
  await requireAdmin();
  return <ContactList kind="shop" params={await searchParams} />;
}
