"use client"

import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Loader2, Lock } from "lucide-react"
import { AuthAlert, AuthButton, AuthField, AuthLinkButton, AuthShell, AuthStack } from "@/components/auth-shell"
import { checkResetToken, errorText, getAuthConfig, resetPassword } from "@/lib/auth-api"
import { useT } from "@/lib/i18n"

function ResetForm() {
  const t = useT()
  const token = useSearchParams().get("token") ?? ""
  const [state, setState] = useState<"checking" | "invalid" | "form" | "done">("checking")
  const [email, setEmail] = useState<string | null>(null)
  const [minLength, setMinLength] = useState(8)
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getAuthConfig().then((c) => setMinLength(c.password_min_length)).catch(() => {})
    if (!token) { setState("invalid"); return }
    checkResetToken(token)
      .then((r) => { setEmail(r.email); setState(r.valid ? "form" : "invalid") })
      .catch(() => setState("invalid"))
  }, [token])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirm) { setError(t("auth.passwordsDiffer")); return }
    setBusy(true)
    setError(null)
    try {
      await resetPassword(token, password)
      setState("done")
    } catch (err) {
      setError(errorText(t, err))
    } finally {
      setBusy(false)
    }
  }

  if (state === "checking") {
    return (
      <AuthShell title={t("auth.resetTitle")}>
        <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t("auth.checkingLink")}</p>
      </AuthShell>
    )
  }
  if (state === "invalid") {
    return (
      <AuthShell title={t("auth.resetTitle")} back>
        <AuthAlert>{t("auth.err.invalid_reset_token")}</AuthAlert>
        <div style={{ marginTop: 22 }}><AuthLinkButton href="/forgot-password">{t("auth.forgot")}</AuthLinkButton></div>
      </AuthShell>
    )
  }
  if (state === "done") {
    return (
      <AuthShell title={t("auth.resetTitle")}>
        <AuthAlert tone="ok">{t("auth.resetDone")}</AuthAlert>
        <div style={{ marginTop: 22 }}><AuthLinkButton href="/login">{t("auth.signIn")}</AuthLinkButton></div>
      </AuthShell>
    )
  }
  return (
    <AuthShell title={t("auth.resetTitle")} subtitle={email ?? undefined} back>
      <form onSubmit={submit}>
        <AuthStack>
          {error && <AuthAlert>{error}</AuthAlert>}
          <AuthField
            label={t("auth.newPassword")}
            icon={<Lock size={17} strokeWidth={1.8} aria-hidden />}
            type="password"
            autoComplete="new-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={minLength}
            hint={t("auth.passwordHint", { min: minLength })}
            required
          />
          <AuthField
            label={t("auth.confirmPassword")}
            icon={<Lock size={17} strokeWidth={1.8} aria-hidden />}
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
        </AuthStack>
        <AuthButton busy={busy} style={{ marginTop: 22 }}>{t("auth.setPassword")}</AuthButton>
      </form>
    </AuthShell>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  )
}
