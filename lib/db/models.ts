import mongoose, { Schema, type Model, type Types } from "mongoose";
import type { BusinessProfile } from "@/lib/profile/schema";
import type { Turn } from "@/lib/interview/machine";
import { ONBOARDING_STEPS, type OnboardingStep } from "@/lib/onboarding/steps";
import type { Picks } from "@/lib/site/assemble";
import type { ReviewReport } from "@/lib/site/checks";
import type { SiteDoc } from "@/lib/site/schema";

/**
 * Profiles and SiteDocs are stored as nested documents (Schema.Types.Mixed) and
 * validated with zod at the boundaries (lib/profile/schema.ts, lib/site/schema.ts).
 * zod is the single source of truth for their shape; Mongo just stores them.
 * Always write Mixed fields with $set so Mongoose persists the change.
 */

const Mixed = Schema.Types.Mixed;

// ---------- Business ----------

/** What the owner chose on the Choose screen. Shape and assembly live in lib/site/assemble.ts. */
export type { Picks } from "@/lib/site/assemble";

/** How each generated version came about, for labels on the Choose screen. */
export type VersionMeta = { label: { en: string; hi: string }; kind: string; usedAi: boolean };

const businessSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    status: { type: String, enum: ONBOARDING_STEPS, default: "basics" },
    isDemo: { type: Boolean, default: false },
    owner: { type: Schema.Types.ObjectId, ref: "Account", index: true }, // the account that made it (none for the demo)
    profile: { type: Mixed, required: true },
    versions: { type: [Mixed], default: [] }, // the 3 generated SiteDocs
    styleBrief: { type: Mixed }, // what the owner likes, from liked screenshots, links, uploads, descriptions
    likedInspiration: { type: [String], default: [] }, // ids from inspiration/library.json
    versionMeta: { type: [Mixed], default: [] }, // VersionMeta per version
    generatingAt: Date, // lock while the 3 versions are being generated
    picks: { type: Mixed, default: {} }, // see Picks
    draft: { type: Mixed }, // assembled + consolidated, awaiting "Looks good"
    review: { type: Mixed }, // ReviewReport for the current draft; unset whenever the draft changes
    reviewingAt: Date, // lock while the final check runs
    site: { type: Mixed }, // the published SiteDoc
    alternatives: { type: [Mixed], default: [] }, // unpicked sections, kept for future A/B
    publishedAt: Date,
  },
  { timestamps: true },
);

export interface BusinessDoc {
  _id: Types.ObjectId;
  slug: string;
  status: OnboardingStep;
  isDemo: boolean;
  owner?: Types.ObjectId;
  profile: BusinessProfile;
  versions: SiteDoc[];
  styleBrief?: unknown; // typed as StyleBrief in lib/style/brief.ts
  likedInspiration: string[];
  picks: Picks;
  versionMeta: VersionMeta[];
  generatingAt?: Date;
  draft?: SiteDoc;
  review?: ReviewReport;
  reviewingAt?: Date;
  site?: SiteDoc;
  alternatives: unknown[];
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

// ---------- Interview ----------
const interviewSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", index: true, required: true },
    language: { type: String, enum: ["en", "hi"], default: "en" },
    turns: { type: [Mixed], default: [] }, // Turn from lib/interview/machine.ts
    done: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// ---------- Day-to-day data ----------
const enquirySchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", index: true, required: true },
    name: String,
    phone: String,
    message: { type: String, required: true },
    channel: { type: String, default: "website" },
    status: { type: String, enum: ["new", "replied"], default: "new" },
    reply: String,
  },
  { timestamps: true },
);

const invoiceSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", index: true, required: true },
    number: String,
    customer: String,
    phone: String,
    amount: Number,
    items: String,
    issuedAt: Date,
    dueAt: Date,
    status: { type: String, enum: ["unpaid", "paid"], default: "unpaid" },
    lastReminderAt: Date,
  },
  { timestamps: true },
);

const saleSchema = new Schema({
  businessId: { type: Schema.Types.ObjectId, ref: "Business", index: true, required: true },
  date: Date,
  item: String,
  qty: Number,
  unit: String,
  amount: Number,
});

const agentCardSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", index: true, required: true },
    title: { type: String, required: true },
    why: String,
    action: { name: String, params: Mixed },
    status: { type: String, enum: ["open", "done", "dismissed"], default: "open" },
  },
  { timestamps: true },
);

const copilotLogSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", index: true },
    utterance: String,
    action: String,
    params: Mixed,
    outcome: { type: String, enum: ["planned", "done", "cancelled", "unsupported", "failed"] },
  },
  { timestamps: true },
);

// Plain interfaces instead of InferSchemaType: Mongoose's inferred generics are slow enough to OOM tsc.
type Id = Types.ObjectId;
export interface InterviewDoc { _id: Id; businessId: Id; language: "en" | "hi"; turns: Turn[]; done: boolean; createdAt: Date }
export interface EnquiryDoc { _id: Id; businessId: Id; name?: string; phone?: string; message: string; channel: string; status: "new" | "replied"; reply?: string; createdAt: Date }
export interface InvoiceDoc { _id: Id; businessId: Id; number: string; customer: string; phone?: string; amount: number; items?: string; issuedAt: Date; dueAt: Date; status: "unpaid" | "paid"; lastReminderAt?: Date }
export interface SaleDoc { _id: Id; businessId: Id; date: Date; item: string; qty: number; unit: string; amount: number }
export interface AgentCardDoc { _id: Id; businessId: Id; title: string; why?: string; action: { name: string; params: Record<string, unknown> }; status: "open" | "done" | "dismissed"; createdAt: Date }
export interface CopilotLogDoc { _id: Id; businessId?: Id; utterance: string; action?: string; params?: unknown; outcome: "planned" | "done" | "cancelled" | "unsupported" | "failed"; createdAt: Date }

/** A shop owner. They log in with their mobile number and a code (fixed in this demo, see lib/auth/token.ts). */
const accountSchema = new Schema(
  {
    phone: { type: String, required: true, unique: true }, // "+91 98290 12345"
    name: String,
    lastLoginAt: Date,
  },
  { timestamps: true },
);
export interface AccountDoc {
  _id: Types.ObjectId;
  phone: string;
  name?: string;
  lastLoginAt?: Date;
  createdAt: Date;
}

/** An owner's photo, already resized in their browser. Kept in Mongo so the app needs no file store. */
const photoSchema = new Schema(
  {
    business: { type: Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    data: { type: Buffer, required: true },
    mime: { type: String, required: true },
    bytes: Number,
  },
  { timestamps: true },
);
export interface PhotoDoc {
  _id: Types.ObjectId;
  business: Types.ObjectId;
  data: Buffer;
  mime: string;
  bytes?: number;
  createdAt: Date;
}

function model<T>(name: string, schema: Schema): Model<T> {
  // In dev, hot reload re-runs this file with an edited schema; a cached model would keep the old one
  // and strict mode would silently drop the new fields on write.
  if (process.env.NODE_ENV === "development" && mongoose.models[name]) mongoose.deleteModel(name);
  return (mongoose.models[name] as Model<T>) ?? (mongoose.model(name, schema) as unknown as Model<T>);
}

export const Business = model<BusinessDoc>("Business", businessSchema);
export const Interview = model<InterviewDoc>("Interview", interviewSchema);
export const Enquiry = model<EnquiryDoc>("Enquiry", enquirySchema);
export const Invoice = model<InvoiceDoc>("Invoice", invoiceSchema);
export const Sale = model<SaleDoc>("Sale", saleSchema);
export const AgentCard = model<AgentCardDoc>("AgentCard", agentCardSchema);
export const CopilotLog = model<CopilotLogDoc>("CopilotLog", copilotLogSchema);
export const Photo = model<PhotoDoc>("Photo", photoSchema);
export const Account = model<AccountDoc>("Account", accountSchema);
