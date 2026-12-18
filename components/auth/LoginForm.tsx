"use client";

import { useActionState } from "react";
import { loginStep, type LoginState } from "@/app/login/actions";
import { strings, type Lang } from "@/lib/i18n";

/** Mobile number, then code, in the language picked with the switch above the card. */
export function LoginForm({ next, demoCode, lang }: { next: string; demoCode: string; lang: Lang }) {
  const t = strings(lang).login;
  const [state, action, pending] = useActionState<LoginState, FormData>(loginStep, { step: "phone" });
  const onCode = state.step === "code";

  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="step" value={state.step} />
      {onCode ? (
        <>
          <input type="hidden" name="phone" value={state.phone} />
          <label className="block">
            <span className="label">{t.codeFor(state.phone ?? "")}</span>
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              aria-invalid={state.error === "code"}
              data-agent="login.code"
              className="input mt-2 !h-14 text-center text-2xl tracking-[0.5em]"
            />
          </label>
          <p className="rounded-lg border border-[#f6e0a8] bg-[#fffaeb] px-4 py-3 text-sm text-[#7a4a00]">
            {t.demo(demoCode)}
          </p>
          {state.error === "code" && (
            <p role="alert" className="text-sm font-medium text-[#c81e3a]">
              {t.codeError}
            </p>
          )}
        </>
      ) : (
        <label className="block">
          <span className="label">{t.phone}</span>
          <span className={`input mt-2 flex items-center overflow-hidden !p-0 focus-within:border-brand focus-within:shadow-[0_0_0_3px_var(--app-brand-soft)] ${state.error === "phone" ? "!border-[#e5484d]" : ""}`}>
            <span className="flex h-full items-center border-r border-line bg-[#f7f7f9] px-3.5 text-app-muted">+91</span>
            <input
              name="phone"
              inputMode="tel"
              autoComplete="tel-national"
              autoFocus
              defaultValue={state.phone?.replace(/^\+91\s?/, "")}
              aria-invalid={state.error === "phone"}
              data-agent="login.phone"
              className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-lg tracking-wide outline-none"
              placeholder="98290 12345"
            />
          </span>
          {state.error === "phone" && (
            <span role="alert" className="mt-2 block text-sm font-medium text-[#c81e3a]">
              {t.phoneError}
            </span>
          )}
        </label>
      )}
      <button type="submit" disabled={pending} data-agent="login.submit" className="btn btn-primary btn-lg btn-block">
        {pending ? "…" : onCode ? t.logIn : t.sendCode}
      </button>
    </form>
  );
}
