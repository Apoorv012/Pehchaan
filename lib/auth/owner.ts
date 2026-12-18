import "server-only";
import { isValidObjectId } from "mongoose";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db/mongo";
import { Business } from "@/lib/db/models";
import { currentAccountId } from "./session";

export class NotAllowed extends Error {}

/**
 * Who may change a business: the account that owns it. The demo shop is open to everyone (it has a reset).
 * Server actions and API routes call this before touching a business; ids alone are not enough.
 */
export async function canEdit(id: string): Promise<boolean> {
  if (!isValidObjectId(id)) return false;
  await db();
  const biz = await Business.findById(id, { owner: 1, isDemo: 1 }).lean<{ owner?: unknown; isDemo?: boolean }>();
  if (!biz) return false;
  if (biz.isDemo) return true;
  const me = await currentAccountId();
  return !!me && String(biz.owner) === me;
}

/** For server actions and routes: throw unless the logged-in account owns this business. */
export async function assertCanEdit(id: string): Promise<void> {
  if (!(await canEdit(id))) throw new NotAllowed("Not allowed");
}

/** For pages: log in first if needed, and 404 a business that belongs to someone else. */
export async function guardPage(id: string, owner: unknown, isDemo: boolean | undefined, here: string): Promise<void> {
  if (isDemo) return;
  const me = await currentAccountId();
  if (!me) redirect(`/login?next=${encodeURIComponent(here)}`);
  if (String(owner) !== me) notFound();
}
