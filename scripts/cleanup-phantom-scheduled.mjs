import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

async function main() {
  const result = await p.interview.deleteMany({
    where: {
      status: "SCHEDULED",
      questions: { none: {} },
    },
  });

  console.log(`Deleted ${result.count} empty, unstarted SCHEDULED phantom sessions.`);

  const remaining = await p.interview.findMany({
    select: { id: true, role: true, status: true, createdAt: true, _count: { select: { questions: true } } },
    orderBy: { createdAt: "desc" },
  });

  console.log("\nRemaining real interviews:", remaining.length);
  remaining.forEach((i) => {
    console.log(`  - [${i.status}] ${i.role} (${i.createdAt.toISOString()}) - ${i._count.questions} questions`);
  });
}

main()
  .then(() => p.$disconnect())
  .catch((e) => {
    console.error(e);
    p.$disconnect();
  });
