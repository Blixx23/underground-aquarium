import type { Metadata } from "next";
import ContactList, { type ListParams } from "./ContactList";

export const metadata: Metadata = { title: "Admin · CRM · Shops" };
export const dynamic = "force-dynamic";

export default async function CrmShops({ searchParams }: { searchParams: Promise<ListParams> }) {
  return <ContactList kind="shop" params={await searchParams} />;
}
