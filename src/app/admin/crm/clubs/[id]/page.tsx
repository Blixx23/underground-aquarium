import type { Metadata } from "next";
import ContactPage from "../../ContactPage";

export const metadata: Metadata = { title: "Admin · CRM · Club" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ContactPage kind="club" id={(await params).id} />;
}
