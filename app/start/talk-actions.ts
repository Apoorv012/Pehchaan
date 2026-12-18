"use server";

import { redirect } from "next/navigation";
import { backend } from "@/lib/backend/client";
import type { Answer } from "@/lib/interview/machine";
import type { TalkSlot } from "@/lib/interview/slots";
import type { TalkState } from "@/server/services/talk";

export type { TalkState };

/** The interview runs on the backend (server/services/talk.ts): the model proposes, code decides. */

export async function getTalk(id: string): Promise<TalkState | null> {
  return backend("getTalk", id);
}

export async function answerTalk(id: string, answer: Answer): Promise<TalkState> {
  return backend("answerTalk", id, answer);
}

export async function redoTalkSlot(id: string, slot: TalkSlot): Promise<TalkState> {
  return backend("redoTalkSlot", id, slot);
}

export async function finishTalk(id: string) {
  redirect((await backend("finishTalk", id)).redirect);
}
