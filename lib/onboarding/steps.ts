/** Onboarding steps in order. A business's status is the step it's on. Kept free of server imports: client components use it. */
export const ONBOARDING_STEPS = ["basics", "talk", "menu", "look", "choose", "review", "published"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** The steps the owner sees in the progress bar (everything before "published"). */
export const VISIBLE_STEPS = ONBOARDING_STEPS.filter((s) => s !== "published") as Exclude<OnboardingStep, "published">[];

export const stepIndex = (s: OnboardingStep) => ONBOARDING_STEPS.indexOf(s);

/** Move forward only: finishing an earlier step again never sends the business backwards. */
export function advance(current: OnboardingStep, finished: OnboardingStep): OnboardingStep {
  const next = ONBOARDING_STEPS[Math.min(stepIndex(finished) + 1, ONBOARDING_STEPS.length - 1)];
  return stepIndex(next) > stepIndex(current) ? next : current;
}

/** Can the owner open this step? Any step up to the one they've reached. */
export function canOpen(reached: OnboardingStep, wanted: OnboardingStep): boolean {
  return stepIndex(wanted) <= stepIndex(reached);
}

export const stepPath = (id: string, step: OnboardingStep) => (step === "published" ? `/start/${id}/done` : `/start/${id}/${step}`);
