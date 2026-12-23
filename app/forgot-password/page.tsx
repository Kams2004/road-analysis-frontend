"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Mail } from "lucide-react"
import { AuthAlert, AuthButton, AuthField, AuthShell, AuthStack } from "@/components/auth-shell"
import { CaptchaWidget, type CaptchaHandle } from "@/components/captcha-widget"
import { errorText, forgotPassword, getAuthConfig, type AuthConfig } from "@/lib/auth-api"
import { useI18n } from "@/lib/i18n"

export default function ForgotPasswordPage() {
  const { t, lang } = useI18n()
  const [config, setConfig] = useState<AuthConfig | null>(null)
  const [email, setEmail] = useState("")
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const captcha = useRef<CaptchaHandle>(null)
  const onCaptcha = useCallback((tok: string | null) => setCaptchaToken(tok), [])

  useEffect(() => {
    getAuthConfig().then(setConfig).catch((e) => setError(errorText(t, e)))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (config?.captcha.provider !== "disabled" && !captchaToken) {
      setError(t("auth.captchaRequired"))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await forgotPassword(email.trim(), captchaToken)
      setSent(true)
    } catch (err) {
      setError(errorText(t, err))
      captcha.current?.reset()
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title={t("auth.forgot")} subtitle={sent ? undefined : t("auth.forgotSub")} back>
      {sent ? (
        <AuthAlert tone="ok">{t("auth.linkSent")}</AuthAlert>
      ) : (
        <form onSubmit={submit}>
          <AuthStack>
            {error && <AuthAlert>{error}</AuthAlert>}
            <AuthField
              label={t("common.email")}
              icon={<Mail size={17} strokeWidth={1.8} aria-hidden />}
              type="email"
              placeholder={t("auth.emailPlaceholder")}
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {config && config.captcha.provider !== "disabled" && (
              <CaptchaWidget ref={captcha} provider={config.captcha.provider} siteKey={config.captcha.site_key}
                             onToken={onCaptcha} lang={lang} />
            )}
          </AuthStack>
          <AuthButton busy={busy} disabled={!config} style={{ marginTop: 22 }}>{t("auth.sendLink")}</AuthButton>
        </form>
      )}
    </AuthShell>
  )
}
