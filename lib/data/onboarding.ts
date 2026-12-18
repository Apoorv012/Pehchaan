import "server-only";
import { notFound, redirect } from "next/navigation";
import { guardPage } from "@/lib/auth/owner";
import { backend } from "@/lib/backend/client";
import type { BusinessDoc } from "@/lib/db/models";
import { canOpen, stepPath, type OnboardingStep } from "@/lib/onboarding/steps";

/** Load an onboarding business (from the backend) as a plain object. */
export async function getOnboarding(id: string): Promise<BusinessDoc | null> {
  return backend("getBusiness", id);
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
