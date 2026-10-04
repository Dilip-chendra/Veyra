import { PrismaClient } from '@prisma/client';

const p = new PrismaClient();

async function check() {
  const users = await p.user.findMany({
    select: { id: true, email: true, name: true, createdAt: true }
  });
  console.log(`=== USERS (${users.length}) ===`);
  console.log(JSON.stringify(users, null, 2));

  const interviews = await p.interview.findMany({
    select: {
      id: true,
      userId: true,
      role: true,
      status: true,
      createdAt: true,
      interviewType: true,
      durationMinutes: true,
      difficulty: true,
      resumeId: true,
      jobDescriptionId: true,
      projectId: true,
      _count: {
        select: {
          questions: true,
          claims: true,
          events: true,
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });
  console.log(`\n=== INTERVIEWS (${interviews.length}) ===`);
  console.log(JSON.stringify(interviews, null, 2));

  const statusCounts = await p.interview.groupBy({
    by: ['status'],
    _count: { id: true }
  });
  console.log('\n=== INTERVIEW STATUS COUNTS ===');
  console.log(JSON.stringify(statusCounts, null, 2));

  const resumes = await p.resume.findMany({
    select: { id: true, userId: true, filename: true, createdAt: true }
  });
  console.log(`\n=== RESUMES (${resumes.length}) ===`);
  console.log(JSON.stringify(resumes, null, 2));

  const claimsCount = await p.candidateClaim.count();
  console.log(`\n=== CANDIDATE CLAIMS TOTAL: ${claimsCount} ===`);

  const questionsCount = await p.interviewQuestion.count();
  const answersCount = await p.interviewAnswer.count();
  console.log(`=== QUESTIONS: ${questionsCount}, ANSWERS: ${answersCount} ===`);

  const reports = await p.interviewReport.findMany({
    select: { id: true, interviewId: true, overallSummary: true, createdAt: true }
  });
  console.log(`\n=== REPORTS (${reports.length}) ===`);
  console.log(JSON.stringify(reports, null, 2));

  const projects = await p.project.findMany({
    select: { id: true, userId: true, name: true, repoUrl: true }
  });
  console.log(`\n=== PROJECTS (${projects.length}) ===`);
  console.log(JSON.stringify(projects, null, 2));
}

check()
  .then(() => p.$disconnect())
  .catch((e) => {
    console.error(e);
    p.$disconnect();
    process.exit(1);
  });
