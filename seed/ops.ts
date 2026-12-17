/**
 * Day-to-day data for the agent inbox, shaped like a small shop's ERP / Tally export.
 * All dummy data. Dates are relative to "now" so the demo always looks current.
 */

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

export const seedEnquiries = [
  { name: "Priya Sharma", phone: "+91 90000 11111", message: "Are you open on Sunday evening? Want to pick up ladoo for a puja.", channel: "website", createdAt: daysAgo(0.2), status: "new" },
  { name: "Rohit Jain", phone: "+91 90000 22222", message: "Need 250 kaju katli boxes for a wedding on 12 Feb. What's the rate?", channel: "website", createdAt: daysAgo(0.6), status: "new" },
  { name: "Anjali", phone: "+91 90000 33333", message: "What time do you close on Sunday?", channel: "website", createdAt: daysAgo(1.5), status: "new" },
  { name: "Vikram Singh", phone: "+91 90000 44444", message: "Sunday ko shaam ko khula hai kya?", channel: "website", createdAt: daysAgo(2.1), status: "new" },
  { name: "Neha Gupta", phone: "+91 90000 55555", message: "Is ghevar available this week or only during Teej?", channel: "website", createdAt: daysAgo(3), status: "replied", reply: "Available on weekends, and daily during Teej." },
  { name: "Karan Mehta", phone: "+91 90000 66666", message: "Do you deliver to Vaishali Nagar? Is Sunday evening open?", channel: "website", createdAt: daysAgo(4), status: "new" },
];

export const seedInvoices = [
  { number: "INV-2041", customer: "Sharma Traders", phone: "+91 90000 77777", amount: 18400, issuedAt: daysAgo(27), dueAt: daysAgo(12), status: "unpaid", items: "120 gift boxes, Diwali corporate order" },
  { number: "INV-2047", customer: "Hotel Rajputana", phone: "+91 90000 88888", amount: 9600, issuedAt: daysAgo(9), dueAt: daysAgo(-6), status: "unpaid", items: "Daily mithai supply, 2 weeks" },
  { number: "INV-2039", customer: "Agarwal Family (wedding)", phone: "+91 90000 99999", amount: 42000, issuedAt: daysAgo(35), dueAt: daysAgo(20), status: "paid", items: "300 wedding boxes" },
];

/** Last 14 days of sales by item, in kg or pieces, plus rupee totals. */
function makeSales() {
  const items = [
    { item: "Kaju Katli", unit: "kg", price: 1100, base: 9 },
    { item: "Motichoor Ladoo", unit: "kg", price: 520, base: 7 },
    { item: "Ghevar", unit: "kg", price: 650, base: 2 },
    { item: "Rasmalai", unit: "piece", price: 40, base: 60 },
    { item: "Mawa Kachori", unit: "piece", price: 35, base: 80 },
  ];
  const rows: { date: Date; item: string; qty: number; unit: string; amount: number }[] = [];
  for (let d = 13; d >= 0; d--) {
    for (const it of items) {
      // deterministic wobble; kaju katli climbs in the last week
      const trend = it.item === "Kaju Katli" && d < 7 ? 1.45 : 1;
      const wobble = 1 + (((d * 7 + it.base) % 5) - 2) / 10;
      const qty = Math.round(it.base * trend * wobble * 10) / 10;
      rows.push({ date: daysAgo(d), item: it.item, qty, unit: it.unit, amount: Math.round(qty * it.price) });
    }
  }
  return rows;
}

export const seedSales = makeSales();
