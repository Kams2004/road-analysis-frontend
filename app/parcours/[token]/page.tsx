import type { Metadata } from "next"
import { SharedTrip } from "@/components/shared-trip"

/** A route recorded with the mobile app and shared by a link: open to anyone who has the link. */
export const metadata: Metadata = {
  title: "Parcours partagé · Ym@ne IDA",
  description: "Un parcours enregistré avec l’application Ym@ne IDA.",
  robots: { index: false, follow: false },
  openGraph: { title: "Parcours partagé · Ym@ne IDA", description: "Un parcours enregistré avec l’application Ym@ne IDA." },
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return <SharedTrip token={token} />
}
