import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function run() {
  const usersCount = await prisma.user.count();
  const attributions = await prisma.referralAttribution.findMany({
    take: 10,
    orderBy: { createdAt: "desc" },
    include: {
      referrer: { select: { id: true, email: true, name: true } },
      referred: { select: { id: true, email: true, name: true } },
    },
  });

  const transactions = await prisma.referralRewardTransaction.findMany({
    take: 10,
    orderBy: { createdAt: "desc" },
    include: {
      referrer: { select: { id: true, email: true } },
      referred: { select: { id: true, email: true } },
    },
  });

  const entitlements = await prisma.interviewEntitlement.groupBy({
    by: ["source", "status"],
    _count: { id: true },
  });

  console.log("=== DB REFERRAL AUDIT ===");
  console.log(`Total users: ${usersCount}`);
  console.log("Entitlements summary:", entitlements);
  console.log(`Referral attributions (${attributions.length}):`, JSON.stringify(attributions, null, 2));
  console.log(`Referral transactions (${transactions.length}):`, JSON.stringify(transactions, null, 2));
}

run()
  .catch((e) => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
