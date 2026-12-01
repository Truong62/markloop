import { AiStatus } from 'src/shared/constants/pin.constants';
import { autoFixEligible } from './mcp-pin-view';

// Finding #1: FAILED (incl. auto-failed after MAX_AI_ATTEMPTS) must NOT be auto-fix-eligible, and the rule
// must be identical wherever it's applied (list_feedback/watch_feedback/get_prompt).
describe('autoFixEligible', () => {
  it('opted-in pin with auto-fix allowed → eligible', () => {
    expect(autoFixEligible({ autoFix: true, aiStatus: null }, true)).toBe(true);
  });

  it('opted-in but project disallows auto-fix → not eligible', () => {
    expect(autoFixEligible({ autoFix: true, aiStatus: null }, false)).toBe(false);
  });

  it('not opted in → not eligible', () => {
    expect(autoFixEligible({ autoFix: null, aiStatus: null }, true)).toBe(false);
    expect(autoFixEligible({ autoFix: false, aiStatus: null }, true)).toBe(false);
  });

  it('QUEUED (Try again / @tag re-consent) → eligible regardless of opt-in flag', () => {
    expect(autoFixEligible({ autoFix: null, aiStatus: AiStatus.QUEUED }, false)).toBe(true);
  });

  it('FAILED (maxed out) → NOT eligible even when opted in and allowed', () => {
    expect(autoFixEligible({ autoFix: true, aiStatus: AiStatus.FAILED }, true)).toBe(false);
  });

  it('WORKING / APPLIED opted-in → eligibility follows the opt-in', () => {
    expect(autoFixEligible({ autoFix: true, aiStatus: AiStatus.WORKING }, true)).toBe(true);
    expect(autoFixEligible({ autoFix: true, aiStatus: AiStatus.APPLIED }, true)).toBe(true);
  });
});
