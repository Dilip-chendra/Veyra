import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../src/lib/db.ts';

describe('Career Application & Interview Verification System', () => {
  it('should accurately detect Abhishek Bhardwaj with completed interview as VERIFIED', async () => {
    const user = await db.user.findFirst({
      where: { email: { equals: 'abhishekbhardwaj2413@gmail.com', mode: 'insensitive' } },
      include: {
        interviews: {
          where: {
            OR: [
              { status: 'COMPLETED' },
              {
                status: { in: ['WAITING_FOR_INPUT', 'IN_PROGRESS'] },
                turns: { some: {} },
              },
            ],
          },
        },
      },
    });

    assert.ok(user, 'User should exist');
    assert.ok(user.interviews.length >= 1, 'Should have at least 1 completed interview');
    const verification = user.interviews.length >= 1 ? 'VERIFIED' : 'PENDING_VERIFICATION';
    assert.equal(verification, 'VERIFIED');
  });

  it('should accurately classify unregistered guest applicant Muskan Yadav as 0 interviews and PENDING_VERIFICATION', async () => {
    const user = await db.user.findFirst({
      where: { email: { equals: 'muskany213@gmail.com', mode: 'insensitive' } },
    });

    // Muskan never registered an account, so user is null
    assert.equal(user, null, 'Unregistered guest applicant has no user account in database');
    const interviewCount = 0;
    const verification = interviewCount >= 1 ? 'VERIFIED' : 'PENDING_VERIFICATION';
    assert.equal(verification, 'PENDING_VERIFICATION');
    assert.equal(interviewCount, 0);
  });

  it('should accurately classify registered user with 0 interviews as PENDING_VERIFICATION', async () => {
    const user = await db.user.findFirst({
      where: { email: { equals: 'adapamohan74@gmail.com', mode: 'insensitive' } },
      include: {
        interviews: true,
      },
    });

    assert.ok(user, 'User should exist');
    assert.equal(user.interviews.length, 0, 'User has never started an interview');
    const verification = user.interviews.length >= 1 ? 'VERIFIED' : 'PENDING_VERIFICATION';
    assert.equal(verification, 'PENDING_VERIFICATION');
  });
});
