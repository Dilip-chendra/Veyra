import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('Career Application & Dual Verification System', () => {
  // Pure logic tests for the verification decision matrix
  function evaluateVerification(interviewCount, socialProof) {
    const hasSocialProof = Boolean(
      socialProof &&
      (
        (socialProof.postUrl && socialProof.postUrl.trim().length > 0) ||
        (socialProof.proofPhotoBase64 && socialProof.proofPhotoBase64.trim().length > 0) ||
        (socialProof.proofPhotoUrl && socialProof.proofPhotoUrl.trim().length > 0)
      )
    );

    let interviewVerification = 'PENDING_VERIFICATION';
    let verificationMethod = 'PENDING';

    if (interviewCount >= 1) {
      interviewVerification = 'VERIFIED';
      verificationMethod = 'AI_INTERVIEW';
    } else if (hasSocialProof) {
      interviewVerification = 'VERIFIED';
      verificationMethod = 'SOCIAL_MEDIA_PROOF';
    }

    return { interviewVerification, verificationMethod, hasSocialProof };
  }

  it('Path A: Candidate with completed AI interview is VERIFIED with method AI_INTERVIEW', () => {
    const res = evaluateVerification(1, null);
    assert.equal(res.interviewVerification, 'VERIFIED');
    assert.equal(res.verificationMethod, 'AI_INTERVIEW');
  });

  it('Path B: Candidate with 0 interviews BUT with social media post URL and proof photo is VERIFIED without taking interview', () => {
    const socialProof = {
      platform: 'LinkedIn',
      postUrl: 'https://www.linkedin.com/posts/dilip-madagari_veyrai-ai-mock-interviews',
      proofPhotoFileName: 'linkedin_post_proof.png',
      proofPhotoBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    };

    const res = evaluateVerification(0, socialProof);
    assert.equal(res.interviewVerification, 'VERIFIED');
    assert.equal(res.verificationMethod, 'SOCIAL_MEDIA_PROOF');
    assert.equal(res.hasSocialProof, true);
  });

  it('Path B (Twitter / X): Candidate with X post URL is VERIFIED without taking interview', () => {
    const socialProof = {
      platform: 'Twitter / X',
      postUrl: 'https://x.com/user/status/123456789',
      proofPhotoFileName: 'x_screenshot.png',
    };

    const res = evaluateVerification(0, socialProof);
    assert.equal(res.interviewVerification, 'VERIFIED');
    assert.equal(res.verificationMethod, 'SOCIAL_MEDIA_PROOF');
  });

  it('Pending Submission: Candidate with 0 interviews and NO social proof can STILL submit, marked PENDING_VERIFICATION', () => {
    const res = evaluateVerification(0, null);
    assert.equal(res.interviewVerification, 'PENDING_VERIFICATION');
    assert.equal(res.verificationMethod, 'PENDING');
    assert.equal(res.hasSocialProof, false);
  });

  it('Empty social proof strings default to PENDING_VERIFICATION', () => {
    const emptySocialProof = {
      platform: 'LinkedIn',
      postUrl: '   ',
      proofPhotoFileName: '',
      proofPhotoBase64: '',
    };
    const res = evaluateVerification(0, emptySocialProof);
    assert.equal(res.interviewVerification, 'PENDING_VERIFICATION');
    assert.equal(res.verificationMethod, 'PENDING');
  });

  it('Interview verification takes precedence when candidate completed an interview AND posted on social media', () => {
    const socialProof = {
      platform: 'LinkedIn',
      postUrl: 'https://linkedin.com/feed/123',
    };
    const res = evaluateVerification(2, socialProof);
    assert.equal(res.interviewVerification, 'VERIFIED');
    assert.equal(res.verificationMethod, 'AI_INTERVIEW');
  });
});
