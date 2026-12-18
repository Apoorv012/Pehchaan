import "server-only";
import { isValidObjectId } from "mongoose";
import { notFound, redirect } from "next/navigation";
import { guardPage } from "@/lib/auth/owner";
import { db } from "@/lib/db/mongo";
import { Business, type BusinessDoc } from "@/lib/db/models";
import { canOpen, stepPath, type OnboardingStep } from "@/lib/onboarding/steps";

/** Load an onboarding business as a plain object (safe to pass to client components). */
export async function getOnboarding(id: string): Promise<BusinessDoc | null> {
  if (!isValidObjectId(id)) return null;
  await db();
  const b = await Business.findById(id).lean<BusinessDoc>();
  return b ? JSON.parse(JSON.stringify(b)) : null;
}

/**
 * For a step page: load the business, 404 if unknown, and send the owner to the step they've
 * actually reached if they try to skip ahead. Going back to an earlier step is always allowed.
 */
export async function loadStep(id: string, step: OnboardingStep): Promise<BusinessDoc> {
  const biz = await getOnboarding(id);
  if (!biz) notFound();
  await guardPage(id, biz.owner, biz.isDemo, stepPath(id, step));
  if (!canOpen(biz.status, step)) redirect(stepPath(id, biz.status));
  return biz;
}
