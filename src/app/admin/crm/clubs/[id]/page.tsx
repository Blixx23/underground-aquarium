import type { Metadata } from "next";
import ContactPage from "../../ContactPage";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · CRM · Club" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  return <ContactPage kind="club" id={(await params).id} />;
}
