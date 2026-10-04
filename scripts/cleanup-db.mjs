// Purge all test/seed users and their data, keeping only real user accounts
// (emails that don't end with .ai, .test, .local synthetic patterns)
import { PrismaClient } from '@prisma/client';

const p = new PrismaClient();

async function main() {
  // Delete all users whose email matches test patterns
  // Keep only accounts with real email domains
  const testUsers = await p.user.findMany({
    where: {
      email: {
        contains: '@veyra.'
      }
    },
    select: { id: true, email: true }
  });
  
  console.log(`Found ${testUsers.length} test users to delete`);
  
  for (const user of testUsers) {
    // Delete related data cascade via Prisma
    await p.user.delete({ where: { id: user.id } });
    console.log(`Deleted test user: ${user.email}`);
  }
  
  // Verify remaining
  const remaining = await p.user.findMany({ select: { id: true, email: true, name: true } });
  console.log(`\nRemaining users (${remaining.length}):`);
  remaining.forEach(u => console.log(`  ${u.email} (${u.name})`));
  
  const interviewCount = await p.interview.count();
  console.log(`\nTotal interviews remaining: ${interviewCount}`);
}

main()
  .then(() => p.$disconnect())
  .catch(e => { console.error(e); p.$disconnect(); process.exit(1); });
