import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('Career Application Mandatory Gate & Verification System', () => {
  /**
   * Pure evaluation logic matching backend API route and frontend validation:
   * 1. Profile Creation is MANDATORY (candidate must be registered on Veyrai).
   * 2. Social Media Post is MANDATORY (public post link min 5 chars required).
   * 3. AI Interview is OPTIONAL (interviewCount >= 1 adds AI verification method).
   */
  function evaluateApplicationGates({ hasProfile, socialProof, interviewCount = 0 }) {
    if (!hasProfile) {
      return {
        allowed: false,
        code: 'PROFILE_REQUIRED',
        error: 'Profile creation required. You must create an account and candidate profile on Veyrai before applying.',
      };
    }

    const hasSocialProof = Boolean(
      socialProof &&
      typeof socialProof.postUrl === 'string' &&
      socialProof.postUrl.trim().length >= 5
    );

    if (!hasSocialProof) {
      return {
        allowed: false,
        code: 'SOCIAL_POST_REQUIRED',
        error: 'Social media post required. You must post about Veyrai on LinkedIn, Twitter / X, Instagram, or YouTube and provide your public post link.',
      };
    }

    const interviewVerification = 'VERIFIED';
    const verificationMethod =
      interviewCount >= 1 ? 'AI_INTERVIEW_AND_SOCIAL_PROOF' : 'SOCIAL_MEDIA_PROOF';

    return {
      allowed: true,
      interviewVerification,
      verificationMethod,
      interviewCount,
      hasSocialProof: true,
      hasProfile: true,
    };
  }

  it('Gate 1 Failure: Guest applicant without a registered profile is REJECTED with PROFILE_REQUIRED', () => {
    const res = evaluateApplicationGates({
      hasProfile: false,
      socialProof: {
        platform: 'LinkedIn',
        postUrl: 'https://linkedin.com/posts/sample-post',
      },
      interviewCount: 0,
    });

    assert.equal(res.allowed, false);
    assert.equal(res.code, 'PROFILE_REQUIRED');
  });

  it('Gate 2 Failure: Registered profile applicant with NO social media post is REJECTED with SOCIAL_POST_REQUIRED', () => {
    const res = evaluateApplicationGates({
      hasProfile: true,
      socialProof: null,
      interviewCount: 0,
    });

    assert.equal(res.allowed, false);
    assert.equal(res.code, 'SOCIAL_POST_REQUIRED');
  });

  it('Gate 2 Failure: Registered profile applicant with empty/whitespace post URL is REJECTED with SOCIAL_POST_REQUIRED', () => {
    const res = evaluateApplicationGates({
      hasProfile: true,
      socialProof: {
        platform: 'LinkedIn',
        postUrl: '   ',
        proofPhotoFileName: '',
      },
      interviewCount: 0,
    });

    assert.equal(res.allowed, false);
    assert.equal(res.code, 'SOCIAL_POST_REQUIRED');
  });

  it('Gate 2 Failure: Post URL shorter than 5 characters is REJECTED with SOCIAL_POST_REQUIRED', () => {
    const res = evaluateApplicationGates({
      hasProfile: true,
      socialProof: {
        platform: 'LinkedIn',
        postUrl: 'http',
      },
      interviewCount: 0,
    });

    assert.equal(res.allowed, false);
    assert.equal(res.code, 'SOCIAL_POST_REQUIRED');
  });

  it('Success Pathway 1 (0 Interviews): Registered profile + LinkedIn post is ACCEPTED with status VERIFIED and method SOCIAL_MEDIA_PROOF', () => {
    const socialProof = {
      platform: 'LinkedIn',
      postUrl: 'https://www.linkedin.com/posts/dilip-madagari_veyrai-ai-mock-interviews',
      proofPhotoFileName: 'linkedin_post_proof.png',
      proofPhotoBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    };

    const res = evaluateApplicationGates({
      hasProfile: true,
      socialProof,
      interviewCount: 0,
    });

    assert.equal(res.allowed, true);
    assert.equal(res.interviewVerification, 'VERIFIED');
    assert.equal(res.verificationMethod, 'SOCIAL_MEDIA_PROOF');
    assert.equal(res.interviewCount, 0);
  });

  it('Success Pathway 2 (0 Interviews): Registered profile + Twitter / X post is ACCEPTED with status VERIFIED without interview', () => {
    const socialProof = {
      platform: 'Twitter / X',
      postUrl: 'https://x.com/user/status/1234567890',
      proofPhotoFileName: 'x_screenshot.png',
    };

    const res = evaluateApplicationGates({
      hasProfile: true,
      socialProof,
      interviewCount: 0,
    });

    assert.equal(res.allowed, true);
    assert.equal(res.interviewVerification, 'VERIFIED');
    assert.equal(res.verificationMethod, 'SOCIAL_MEDIA_PROOF');
  });

  it('Success Pathway 3 (Bonus Interview): Registered profile + Social post + 1 completed interview is ACCEPTED as AI_INTERVIEW_AND_SOCIAL_PROOF', () => {
    const socialProof = {
      platform: 'LinkedIn',
      postUrl: 'https://www.linkedin.com/posts/sample-post-12345',
    };

    const res = evaluateApplicationGates({
      hasProfile: true,
      socialProof,
      interviewCount: 1,
    });

    assert.equal(res.allowed, true);
    assert.equal(res.interviewVerification, 'VERIFIED');
    assert.equal(res.verificationMethod, 'AI_INTERVIEW_AND_SOCIAL_PROOF');
    assert.equal(res.interviewCount, 1);
  });

  it('Success Pathway 4 (Multiple Interviews): Registered profile + Social post + 3 completed interviews is ACCEPTED as AI_INTERVIEW_AND_SOCIAL_PROOF', () => {
    const socialProof = {
      platform: 'YouTube',
      postUrl: 'https://youtube.com/watch?v=sample123',
    };

    const res = evaluateApplicationGates({
      hasProfile: true,
      socialProof,
      interviewCount: 3,
    });

    assert.equal(res.allowed, true);
    assert.equal(res.interviewVerification, 'VERIFIED');
    assert.equal(res.verificationMethod, 'AI_INTERVIEW_AND_SOCIAL_PROOF');
    assert.equal(res.interviewCount, 3);
  });
});
