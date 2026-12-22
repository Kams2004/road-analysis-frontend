"use client"

/** Settings → Community & mobile → Mobile app (sections mobile, trial and billing). */
import { SettingsShell } from "@/components/settings/settings-shell"
import { CommunitySettingsSection } from "@/components/community-settings"

export default function Page() {
  return (
    <SettingsShell readOnlyNotice={false}>
      <CommunitySettingsSection heading={false} only={["mobile", "trial", "billing"]} />
    </SettingsShell>
  )
}
