import "server-only";
import { notFound, redirect } from "next/navigation";
import { currentAccountId } from "./session";

/**
 * Who may *see* an owner's page. Who may *change* a business is checked by the backend on every
 * write (server/ctx.ts, assertCanEdit), with the account id this app sends along.
 * For pages: log in first if needed, and 404 a business that belongs to someone else.
 */
export async function guardPage(id: string, owner: unknown, isDemo: boolean | undefined, here: string): Promise<void> {
  if (isDemo) return;
  const me = await currentAccountId();
  if (!me) redirect(`/login?next=${encodeURIComponent(here)}`);
  if (String(owner) !== me) notFound();
}
