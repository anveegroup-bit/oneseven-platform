/* Demo data: run with `npm run db:seed`. Login: demo@oneseven.local / demo12345 */
import { PrismaClient, type LeadStage, type LoanType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DOCS_FOR } from "../src/lib/capital";

const db = new PrismaClient();

async function main() {
  const email = "demo@oneseven.local";
  const existing = await db.user.findUnique({ where: { email } });
  if (existing && process.env.SEED_IF_MISSING === "1") {
    console.log("Demo data already present, skipping.");
    return;
  }
  if (existing) {
    const m = await db.membership.findFirst({ where: { userId: existing.id } });
    if (m) await db.organization.delete({ where: { id: m.organizationId } });
    await db.user.delete({ where: { id: existing.id } });
    await db.user.deleteMany({ where: { email: { in: ["priya@oneseven.local", "rahul@oneseven.local"] } } });
  }
  const hash = await bcrypt.hash("demo12345", 12);
  const org = await db.organization.create({ data: { name: "Demo Finserv (Pune)", city: "Pune" } });
  const owner = await db.user.create({ data: { name: "Anand Kulkarni", email, passwordHash: hash } });
  const priya = await db.user.create({ data: { name: "Priya Deshmukh", email: "priya@oneseven.local", passwordHash: hash } });
  const rahul = await db.user.create({ data: { name: "Rahul Patil", email: "rahul@oneseven.local", passwordHash: hash } });
  await db.membership.createMany({
    data: [
      { userId: owner.id, organizationId: org.id, role: "OWNER" },
      { userId: priya.id, organizationId: org.id, role: "MANAGER" },
      { userId: rahul.id, organizationId: org.id, role: "AGENT" },
    ],
  });
  await db.subscription.create({ data: { organizationId: org.id, appKey: "capital", status: "ACTIVE", plan: "PROFESSIONAL" } });

  // Sample lenders and partners (fictional names).
  const lenders = await Promise.all([
    db.lender.create({ data: { organizationId: org.id, name: "Sahyadri NBFC", type: "NBFC", payoutPercent: 1.5, products: ["BUSINESS", "WORKING_CAPITAL", "LAP"], contactName: "M. Joshi" } }),
    db.lender.create({ data: { organizationId: org.id, name: "Deccan Co-op Bank", type: "BANK", payoutPercent: 0.75, products: ["HOME", "LAP", "VEHICLE"] } }),
    db.lender.create({ data: { organizationId: org.id, name: "QuickCred Fintech", type: "FINTECH", payoutPercent: 2, products: ["PERSONAL", "BUSINESS"] } }),
  ]);
  const partners = await Promise.all([
    db.partner.create({ data: { organizationId: org.id, name: "Shree Ganesh Associates", city: "Pune", payoutPercent: 0.5 } }),
    db.partner.create({ data: { organizationId: org.id, name: "Kolhapur Loan Point", city: "Kolhapur", payoutPercent: 0.6 } }),
  ]);

  const names = ["Sanjay Pawar", "Meera Iyer", "Vikram Shinde", "Neha Gokhale", "Arjun Mehta", "Kavita Jadhav", "Rohit Bhosale", "Sneha Kale",
    "Imran Shaikh", "Pooja Nair", "Amit Deshpande", "Swati More", "Nikhil Rane", "Farhan Qureshi", "Anjali Chavan", "Suresh Gaikwad", "Ritu Agarwal", "Manoj Thakur"];
  const stages: LeadStage[] = ["NEW", "NEW", "CONTACTED", "CONTACTED", "DOCS_PENDING", "DOCS_PENDING", "LOGGED_IN", "LOGGED_IN", "SANCTIONED",
    "SANCTIONED", "DISBURSED", "DISBURSED", "DISBURSED", "DISBURSED", "REJECTED", "NEW", "CONTACTED", "DOCS_PENDING"];
  const types: LoanType[] = ["BUSINESS", "WORKING_CAPITAL", "LAP", "HOME", "PERSONAL", "VEHICLE"];
  const cities = ["Pune", "Mumbai", "Nashik", "Kolhapur", "Satara", "Nagpur"];
  const team = [owner, priya, rahul];

  for (let i = 0; i < names.length; i++) {
    const stage = stages[i];
    const loanType = types[i % types.length];
    const amount = [500000, 1200000, 2500000, 3500000, 800000, 1500000][i % 6];
    const lender = ["LOGGED_IN", "SANCTIONED", "DISBURSED", "REJECTED"].includes(stage) ? lenders[i % 3] : null;
    const created = new Date(Date.now() - (20 - i) * 864e5);
    const lead = await db.lead.create({
      data: {
        organizationId: org.id,
        applicantName: names[i],
        phone: `98${String(22000000 + i * 1371).padStart(8, "0")}`,
        city: cities[i % cities.length],
        businessName: ["BUSINESS", "WORKING_CAPITAL"].includes(loanType) ? `${names[i].split(" ")[1]} Traders` : null,
        loanType,
        amountRequested: amount,
        monthlyIncome: amount / 10,
        stage,
        source: i % 3 === 0 ? "Partner" : i % 3 === 1 ? "Website" : "Referral",
        lenderId: lender?.id,
        partnerId: i % 3 === 0 ? partners[i % 2].id : null,
        assignedToId: team[i % 3].id,
        sanctionedAmount: ["SANCTIONED", "DISBURSED"].includes(stage) ? amount * 0.9 : null,
        disbursedAmount: stage === "DISBURSED" ? amount * 0.9 : null,
        disbursedAt: stage === "DISBURSED" ? new Date(Date.now() - i * 3600e3) : null,
        rejectionReason: stage === "REJECTED" ? "CIBIL score below lender cut-off" : null,
        nextFollowUpAt: ["NEW", "CONTACTED", "DOCS_PENDING"].includes(stage) ? new Date(Date.now() + ((i % 4) - 2) * 864e5) : null,
        createdAt: created,
        documents: {
          create: DOCS_FOR[loanType].map((kind, k) => ({
            kind,
            status: stage === "DISBURSED" || stage === "SANCTIONED" ? "VERIFIED" : k < (i % 4) ? "RECEIVED" : "PENDING",
          })),
        },
        activities: {
          create: [
            { userId: team[i % 3].id, kind: "stage", text: "Lead created", createdAt: created },
            ...(stage !== "NEW" ? [{ userId: team[i % 3].id, kind: "call", text: "Spoke to applicant, explained documents needed.", createdAt: new Date(created.getTime() + 3600e3) }] : []),
          ],
        },
      },
    });
    void lead;
  }
  console.log("Seeded demo organisation. Sign in as demo@oneseven.local / demo12345");
}

main().finally(() => db.$disconnect());
