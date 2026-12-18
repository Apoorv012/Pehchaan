import "server-only";
import type { Ctx } from "./ctx";
import * as account from "./services/account";
import * as dashboard from "./services/dashboard";
import * as onboarding from "./services/onboarding";
import * as photos from "./services/photos";
import * as reads from "./services/reads";
import * as talk from "./services/talk";

/**
 * Every JSON call the Vercel app can make: POST /rpc/<name> with { args: [...] }.
 * Each service takes the caller (Ctx) first, then its own arguments.
 * The Vercel side imports only the *type* of this table (lib/backend/client.ts), so the
 * call sites are type-checked without any of this code (or its secrets) reaching Vercel.
 */
export const rpc = {
  // reads for pages
  getBusiness: reads.getBusiness,
  getBusinessBySlug: reads.getBusinessBySlug,
  getDashboard: reads.getDashboard,
  listSites: reads.listSites,
  config: reads.config,
  // login
  login: account.login,
  // onboarding
  startOnboarding: onboarding.startOnboarding,
  saveBasics: onboarding.saveBasics,
  getTalk: talk.getTalk,
  answerTalk: talk.answerTalk,
  redoTalkSlot: talk.redoTalkSlot,
  finishTalk: talk.finishTalk,
  saveMenu: onboarding.saveMenu,
  saveLook: onboarding.saveLook,
  makeVersions: onboarding.makeVersions,
  savePicks: onboarding.savePicks,
  finaliseChoice: onboarding.finaliseChoice,
  runReview: onboarding.runReview,
  publishSite: onboarding.publishSite,
  // photos
  setShopPhoto: photos.setShopPhoto,
  setItemPhoto: photos.setItemPhoto,
  // dashboard, co-pilot, editor
  saveDetails: dashboard.saveDetails,
  saveOfferings: dashboard.saveOfferings,
  saveHours: dashboard.saveHours,
  setSectionVisible: dashboard.setSectionVisible,
  askCopilot: dashboard.askCopilot,
  logOutcome: dashboard.logOutcome,
  applyAction: dashboard.applyAction,
  resetDemoShop: dashboard.resetDemoShop,
  improveSite: dashboard.improveSite,
  publishEdits: dashboard.publishEdits,
  liveSite: dashboard.liveSite,
} satisfies Record<string, (ctx: Ctx, ...args: never[]) => Promise<unknown>>;

export type Rpc = typeof rpc;
export type RpcName = keyof Rpc;
