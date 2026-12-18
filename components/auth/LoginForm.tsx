"use client";

import { useActionState } from "react";
import { loginStep, type LoginState } from "@/app/login/actions";

/** Mobile number, then code. English with Hindi underneath: we don't know their language yet. */
export function LoginForm({ next, demoCode }: { next: string; demoCode: string }) {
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
            <span className="label">
              Enter the code sent to {state.phone}
              <span className="hint block font-normal" lang="hi">{state.phone} पर भेजा गया कोड लिखें</span>
            </span>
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
            Demo: no SMS is sent. The code is <strong>{demoCode}</strong>.
            <span className="mt-0.5 block" lang="hi">डेमो: SMS नहीं जाता। कोड {demoCode} है।</span>
          </p>
          {state.error === "code" && (
            <p role="alert" className="text-sm font-medium text-[#c81e3a]">
              That code isn&apos;t right. Please try again. <span lang="hi">यह कोड सही नहीं है।</span>
            </p>
          )}
        </>
      ) : (
        <label className="block">
          <span className="label">
            Your mobile number
            <span className="hint block font-normal" lang="hi">आपका मोबाइल नंबर</span>
          </span>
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
              Please enter a 10-digit Indian mobile number. <span lang="hi">10 अंकों का मोबाइल नंबर लिखें।</span>
            </span>
          )}
        </label>
      )}
      <button type="submit" disabled={pending} data-agent="login.submit" className="btn btn-primary btn-lg btn-block">
        {pending ? "…" : onCode ? "Log in · लॉग इन" : "Send code · कोड भेजें"}
      </button>
    </form>
  );
}
