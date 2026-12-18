/**
 * npm run claim -- 98290 12345
 * Gives every website that has no owner yet (made before logins existed) to the account with this
 * mobile number, creating the account if needed. The demo shop is left alone: it is open to everyone.
 *
 * npm run claim -- 98290 12345 --from 90000 00001
 * Moves every website of the --from account to this one instead.
 */
process.loadEnvFile?.(".env.local");

async function main() {
  const { db, disconnectDb } = await import("../lib/db/mongo");
  const { Account, Business } = await import("../lib/db/models");
  const { normaliseIndianMobile } = await import("../lib/profile/phone");
  const args = process.argv.slice(2);
  const at = args.indexOf("--from");
  const phone = normaliseIndianMobile((at < 0 ? args : args.slice(0, at)).join(" "));
  const from = at < 0 ? null : normaliseIndianMobile(args.slice(at + 1).join(" "));
  if (!phone || (at >= 0 && !from)) throw new Error("Usage: npm run claim -- <mobile number> [--from <mobile number>]");
  await db();
  const account = await Account.findOneAndUpdate({ phone }, { $setOnInsert: { phone } }, { upsert: true, returnDocument: "after" });
  let which: Record<string, unknown> = { owner: { $exists: false } };
  if (from) {
    const old = await Account.findOne({ phone: from }, { _id: 1 }).lean();
    if (!old) throw new Error(`No account with ${from}`);
    which = { owner: old._id };
  }
  const res = await Business.updateMany({ ...which, isDemo: { $ne: true } }, { $set: { owner: account._id } });
  console.log(`${res.modifiedCount} website(s) now belong to ${phone}. Log in with that number to see them.`);
  await disconnectDb();
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

export {};
