import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { Logo } from "@/components/ui/AppHeader";
import { LangSwitch } from "@/components/ui/LangSwitch";
import { currentAccountId } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/token";
import { backendConfig } from "@/lib/backend/client";
import { strings } from "@/lib/i18n";
import { uiLang } from "@/lib/i18n/server";

async function Login({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const raw = (await searchParams).next;
  const next = safeNext(Array.isArray(raw) ? raw[0] : raw);
  if (await currentAccountId()) redirect(next);
  const lang = await uiLang();
  const t = strings(lang).login;
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-16" lang={lang}>
      <div className="flex w-full max-w-md items-center justify-between">
        <Logo />
        <LangSwitch lang={lang} />
      </div>
      <div className="card card-pad mt-8 w-full max-w-md shadow-[var(--shadow-md)] sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
        <p className="mt-1.5 text-app-muted">{t.subtitle}</p>
        <LoginForm next={next} demoCode={(await backendConfig()).demoCode} lang={lang} />
      </div>
    </main>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}
