import "server-only";
import { isValidObjectId } from "mongoose";
import { db } from "@/lib/db/mongo";
import { Business } from "@/lib/db/models";
import type { Lang } from "@/lib/i18n";

/**
 * Who is asking. The Vercel app verifies the login cookie and passes the account id along with
 * the shared BACKEND_TOKEN (see server/http.ts), so services never read cookies themselves.
 */
export type Ctx = {
  accountId: string | null;
  /** The app language picked with the header switch (a cookie on the Vercel side), if any. */
  lang?: Lang;
};

/** An error with an HTTP status. The message is sent to the caller, so keep it free of internals. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export class NotAllowed extends HttpError {
  constructor() {
    super(403, "Not allowed");
  }
}

/**
 * Who may change a business: the account that owns it. The demo shop is open to everyone (it has a reset).
 * Every service that touches a business calls this first; ids alone are not enough.
 */
export async function canEdit(ctx: Ctx, id: string): Promise<boolean> {
  if (!isValidObjectId(id)) return false;
  await db();
  const biz = await Business.findById(id, { owner: 1, isDemo: 1 }).lean<{ owner?: unknown; isDemo?: boolean }>();
  if (!biz) return false;
  if (biz.isDemo) return true;
  return !!ctx.accountId && String(biz.owner) === ctx.accountId;
}

export async function assertCanEdit(ctx: Ctx, id: string): Promise<void> {
  if (!(await canEdit(ctx, id))) throw new NotAllowed();
}

/** The language to answer in: the app's chosen language, else the business's own. */
export const replyLang = (ctx: Ctx, fallback: Lang): Lang => ctx.lang ?? fallback;

/** Services return this instead of calling Next's redirect(): the Vercel action does the redirect. */
export type Go = { redirect: string };
export const go = (to: string): Go => ({ redirect: to });
