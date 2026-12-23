"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, Car, ChevronLeft, CircleCheck, Eye, EyeOff, Loader2, MapPin, MessageSquare, TriangleAlert } from "lucide-react"
import { BRAND_NAME } from "@/components/brand"
import { LanguageSelect } from "@/components/language-select"
import { useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import s from "./auth-shell.module.css"

// The road is a vector drawing made by scripts/gen-auth-road.py (public/auth-road.svg), which prints where
// its three position pins stand: RINGS. The three example labels float beside them. All in parts of the
// picture's square, so they follow it when it is drawn smaller on a phone.
const RINGS = [
  { left: "77.5%", top: "49.6%", delay: "0s" },
  { left: "32.3%", top: "13.6%", delay: "-0.8s" },
  { left: "49.3%", top: "8.5%", delay: "-1.6s" },
]
const PILLS = [
  { key: "pothole", color: "#E5384A", icon: TriangleAlert, left: "46.6%", top: "38%", delay: "0s" },
  { key: "report", color: "#F28A1B", icon: MessageSquare, left: "63%", top: "10.5%", delay: "-1.4s" },
  { key: "traffic", color: "#14A650", icon: Car, left: "60.5%", top: "-1.5%", delay: "-2.6s" },
] as const

// The white panel's edge: bubbles straddling it, and smaller ones drifting over the scene.
const EDGE = [
  [-4, -35, 132], [6, -29, 142], [15, -60, 100], [25, -49, 104], [35, -29, 166], [46, -39, 156],
  [56, -31, 96], [66, -52, 146], [76, -41, 100], [86, -61, 102], [96, -29, 146], [104, -33, 164],
]
const DRIFT = [
  [24, 8, 20, 0.5, 0], [33, 17, 34, 0.38, -1.2], [48, 29, 18, 0.45, -2.4], [18, 40, 48, 0.3, -0.6],
  [57, 52, 26, 0.4, -1.8], [30, 63, 64, 0.26, -3], [72, 76, 32, 0.34, -0.9], [42, 88, 44, 0.3, -2.1],
  [96, 22, 12, 0.5, -1.5], [108, 58, 16, 0.4, -2.7], [84, 95, 24, 0.3, -0.3],
]

/**
 * Sign-in layout, the same card for every step (sign-in, security check, two-step code, forgotten and new
 * password): the green scene with the winding road on the left, the form on the right under the logo badge.
 * `back` puts "Back to sign in" above the title: a link to /login, or a button when a handler is given.
 */
export function AuthShell({
  title,
  subtitle,
  back,
  children,
}: {
  title: string
  subtitle?: string
  back?: true | (() => void)
  children: React.ReactNode
}) {
  const t = useT()
  const backBody = <><ChevronLeft size={15} strokeWidth={1.8} aria-hidden />{t("auth.backToLogin")}</>

  return (
    <div className={s.pg}>
      <div className={s.cd}>
        <div className={s.sc}>
          <div className={s.dots} />
          <i className={cn(s.st, s.pl1)} />
          <i className={cn(s.st, s.pl2)} />
          <div className={s.hd}>
            <small><MapPin size={13} strokeWidth={2.2} aria-hidden />{t("auth.scene.kicker")}</small>
            <h2>{t("auth.scene.welcome")} <em>{BRAND_NAME}</em></h2>
          </div>
          <div className={s.rd}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/auth-road.svg" alt="" width={620} height={620} />
            {RINGS.map((r) => (
              <i key={r.left} className={s.pr} style={{ left: r.left, top: r.top, animationDelay: r.delay }} />
            ))}
            {PILLS.map((p, i) => (
              <div key={p.key} className={cn(s.pill, i > 0 && s.pillExtra)} style={{ left: p.left, top: p.top, animationDelay: p.delay }} aria-hidden>
                <i style={{ background: p.color }}><p.icon size={13} strokeWidth={2.2} /></i>
                <span><b>{t(`auth.scene.${p.key}`)}</b><em>{t(`auth.scene.${p.key}Sub`)}</em></span>
              </div>
            ))}
          </div>
        </div>

        <div className={s.fp}>
          {EDGE.map(([top, left, size]) => (
            <i key={top} className={s.eb} style={{ top: `${top}%`, left, width: size, height: size, marginTop: -size / 2 }} />
          ))}
          {DRIFT.map(([gap, top, size, opacity, delay]) => (
            <i key={`${gap}-${top}`} className={s.fb}
               style={{ right: `calc(100% + ${gap}px)`, top: `${top}%`, width: size, height: size, opacity, animationDelay: `${delay}s` }} />
          ))}
          <div className={s.fi}>
            <div className={s.lb}>
              {/* The logo always stays on navy: its car is drawn in white. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className={s.bd}><img src="/logo-mark.png" alt={`Logo ${BRAND_NAME}`} width={90} height={90} /></div>
              <b>Waka<span>Fine</span></b>
              <em>{t("auth.subtitle")}</em>
            </div>
            <div className={s.body}>
              {back && (typeof back === "function"
                ? <button type="button" className={s.back} onClick={back}>{backBody}</button>
                : <Link href="/login" className={s.back}>{backBody}</Link>)}
              <h1 className={cn(s.h1, !subtitle && s.h1Alone)}>{title}</h1>
              {subtitle && <p className={s.sub}>{subtitle}</p>}
              {children}
            </div>
          </div>
        </div>

        <div className={s.lg}><LanguageSelect compact className={s.lgBtn} /></div>
        <div className={s.cp}>
          © {new Date().getFullYear()} {BRAND_NAME} · Powered by
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/camtrack-logo.png" alt="Camtrack" width={480} height={238} />
        </div>
      </div>
    </div>
  )
}

/** The fields of a form, 16 px apart. */
export function AuthStack({ children }: { children: React.ReactNode }) {
  return <div className={s.stack}>{children}</div>
}

type FieldProps = Omit<React.ComponentProps<"input">, "className"> & {
  label: string
  icon: React.ReactNode
  /** Red frame: the server refused what was typed. */
  invalid?: boolean
  hint?: string
}

/** Labelled field of the sign-in pages: icon, input and, for a password, the show / hide button. */
export function AuthField({ label, icon, invalid, hint, type, ...input }: FieldProps) {
  const t = useT()
  const secret = type === "password"
  const [shown, setShown] = useState(false)
  return (
    <label className={s.field}>
      <span className={s.fieldLabel}>{label}</span>
      <span className={cn(s.fld, invalid && s.fldBad)}>
        {icon}
        <input {...input} type={secret ? (shown ? "text" : "password") : type} aria-label={label} aria-invalid={invalid || undefined} className={s.input} />
        {secret && (
          <button type="button" className={s.eye} onClick={() => setShown((v) => !v)}
                  aria-label={shown ? t("auth.hidePassword") : t("auth.showPassword")} aria-pressed={shown}>
            {shown ? <EyeOff size={17} strokeWidth={1.8} /> : <Eye size={17} strokeWidth={1.8} />}
          </button>
        )}
      </span>
      {hint && <span className={s.hint} style={{ display: "block" }}>{hint}</span>}
    </label>
  )
}

/** The page's one action: the green bar with its arrow, a turning ring while it works. */
export function AuthButton({ busy, children, className, ...props }: React.ComponentProps<"button"> & { busy?: boolean }) {
  return (
    <button type="submit" {...props} disabled={props.disabled || busy} className={cn(s.btn, className)}>
      {children}
      {busy ? <Loader2 size={16} className={s.spin} aria-hidden /> : <ArrowRight size={16} strokeWidth={2.2} aria-hidden />}
    </button>
  )
}

/** Same bar as AuthButton, as a link. */
export function AuthLinkButton({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className={s.btn}>{children}<ArrowRight size={16} strokeWidth={2.2} aria-hidden /></Link>
}

/** Message over the fields: what the server refused (red), or what was done (green). */
export function AuthAlert({ tone = "error", children, className }: { tone?: "error" | "ok"; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn(s.alert, tone === "ok" && s.alertOk, className)} role={tone === "error" ? "alert" : "status"}>
      {tone === "ok" ? <CircleCheck size={16} strokeWidth={2} aria-hidden /> : <TriangleAlert size={16} strokeWidth={2} aria-hidden />}
      <span>{children}</span>
    </div>
  )
}

/** "Remember me" and "Forgot password?" on one line, between the fields and the button. */
export function AuthRow({ children }: { children: React.ReactNode }) {
  return <div className={s.row}>{children}</div>
}

export const authStyles = { check: s.check, link: s.link }
