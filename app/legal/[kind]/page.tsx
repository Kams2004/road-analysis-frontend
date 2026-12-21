import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { LegalPage } from "@/components/legal-page"
import { LEGAL_KINDS, type LegalKind } from "@/lib/legal-api"

const TITLES: Record<LegalKind, string> = {
  terms: "Conditions générales d’utilisation",
  privacy: "Politique de confidentialité",
  data_consent: "Consentement au traitement des données",
}
type Props = { params: Promise<{ kind: string }> }
const known = (k: string): k is LegalKind => (LEGAL_KINDS as readonly string[]).includes(k)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { kind } = await params
  return known(kind) ? { title: `${TITLES[kind]} · Waka Fine` } : {}
}

export default async function Page({ params }: Props) {
  const { kind } = await params
  if (!known(kind)) notFound()
  return <LegalPage kind={kind} />
}
