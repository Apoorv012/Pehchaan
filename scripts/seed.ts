/**
 * npm run seed: reset the demo business (Meera Sweets) in the database from MONGODB_URI.
 * Loads .env.local itself so it can run outside Next.
 */
process.loadEnvFile?.(".env.local");

async function main() {
  const { db, disconnectDb } = await import("../lib/db/mongo");
  const { resetDemo } = await import("../lib/db/seed");
  const { Business, Enquiry, Invoice, Sale } = await import("../lib/db/models");
  await db();
  await resetDemo();
  const [b, e, i, s] = await Promise.all([Business.countDocuments(), Enquiry.countDocuments(), Invoice.countDocuments(), Sale.countDocuments()]);
  console.log(`Seeded. businesses=${b} enquiries=${e} invoices=${i} sales=${s}`);
  await disconnectDb();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

export {};
