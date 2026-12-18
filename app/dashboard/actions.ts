"use server";

import { backend } from "@/lib/backend/client";
import type { Action, TOGGLE_SECTIONS } from "@/lib/copilot/actions";
import type { Offering } from "@/lib/profile/schema";
import type { CopilotPlan, Details, SaveResult } from "@/server/services/dashboard";

export type { CopilotPlan, Details, SaveResult };

/**
 * Everything the dashboard saves, done by the backend (server/services/dashboard.ts).
 * The public site reads the profile at render time, so saving is all it takes for the live site to change.
 */

export async function saveDetails(id: string, input: Details): Promise<SaveResult> {
  return backend("saveDetails", id, input);
}

export async function saveOfferings(id: string, rows: Offering[]): Promise<SaveResult> {
  return backend("saveOfferings", id, rows);
}

export async function saveHours(id: string, hours: unknown): Promise<SaveResult> {
  return backend("saveHours", id, hours);
}

export async function setSectionVisible(id: string, section: (typeof TOGGLE_SECTIONS)[number], show: boolean): Promise<SaveResult> {
  return backend("setSectionVisible", id, section, show);
}

/** What did the owner ask for? Returns a checked action and the sentence to confirm it, or an answer. */
export async function askCopilot(id: string, utterance: string): Promise<CopilotPlan> {
  return backend("askCopilot", id, utterance);
}

export async function logOutcome(logId: string, outcome: "done" | "cancelled" | "failed"): Promise<void> {
  await backend("logOutcome", logId, outcome);
}

/** If the page can't be driven (element missing, tab closed mid-way), make the same change directly. */
export async function applyAction(id: string, action: Action): Promise<SaveResult> {
  return backend("applyAction", id, action);
}

/** Demo shop only: put the seeded data back, so every walkthrough starts the same. */
export async function resetDemoShop(id: string): Promise<SaveResult> {
  return backend("resetDemoShop", id);
}
