import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { Logo } from "@/components/ui/AppHeader";
import { currentAccountId } from "@/lib/auth/session";
import { loginCode, safeNext } from "@/lib/auth/token";

async function Login({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const raw = (await searchParams).next;
  const next = safeNext(Array.isArray(raw) ? raw[0] : raw);
  if (await currentAccountId()) redirect(next);
  return <LoginForm next={next} demoCode={loginCode()} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-16">
      <Logo />
      <div className="card card-pad mt-8 w-full max-w-md shadow-[var(--shadow-md)] sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Log in</h1>
        <p className="mt-1.5 text-app-muted">
          To make and manage your websites.
          <span className="block" lang="hi">अपनी वेबसाइट बनाने और संभालने के लिए लॉग इन करें</span>
        </p>
        <Suspense fallback={<div className="mt-8 h-40" />}>
          <Login searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
