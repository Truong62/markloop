import type { Project } from 'generated/prisma/client';
import type { SlimPinWithComments } from 'src/pin/pin.repo';
import { AiStatus, PinCommentKind, PinStatus } from 'src/shared/constants/pin.constants';
import { pinClarity, routeType } from './prompt/prompt';

const AI_AUTHOR = /\bai\b|agent|claude|gpt|opus|sonnet|haiku|bot/i;
const FEEDBACK_SNIPPET_LENGTH = 100;
const AI_NOTE_MAX_LENGTH = 200;

// Single source of truth for opportunistic auto-fix eligibility, so the FAILED guard can't drift between
// list_feedback / watch_feedback / get_prompt again (round-2 finding #1):
//  - QUEUED = explicit re-consent ("Try again" / @tag, which resets the attempt budget) → always eligible;
//  - FAILED (incl. auto-failed after MAX_AI_ATTEMPTS) → NOT eligible, needs human review;
//  - NEEDS_INFO → NOT eligible: the pin is parked waiting for the reviewer's answer (ask_clarification);
//    it auto-re-queues on reply — an agent must not re-pick it before then;
//  - otherwise: project allows auto-fix AND the commenter opted this pin in.
export function autoFixEligible(
  pin: { autoFix: boolean | null; aiStatus: AiStatus | null },
  allowAutoFix: boolean,
): boolean {
  if (pin.aiStatus === AiStatus.QUEUED) return true;
  if (pin.aiStatus === AiStatus.FAILED || pin.aiStatus === AiStatus.NEEDS_INFO) return false;
  return allowAutoFix && pin.autoFix === true;
}

export interface PinAnchor {
  selector?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  elementText?: string;
}

export const readAnchor = (pin: Pick<SlimPinWithComments, 'anchor'>): PinAnchor =>
  (pin.anchor as PinAnchor | null) || {};

const describeAuthor = (source: { author?: { name: string } | null; authorName: string | null }): string =>
  source.author?.name || source.authorName || 'anon';

export function toPinView(pin: SlimPinWithComments) {
  const anchor = readAnchor(pin);
  const hasRect = !!(anchor.w || anchor.h);
  const selector = anchor.selector || '';
  const idFromSelector = /#([A-Za-z0-9_-]+)/.exec(selector)?.[1] || '';
  const ariaLabelFromSelector = /\[aria-label=["']?([^"'\]]+)/.exec(selector)?.[1]?.trim() || '';
  return {
    pin_id: pin.id,
    text: pin.text || '',
    author: describeAuthor(pin),
    ts: pin.createdAt instanceof Date ? pin.createdAt.toISOString() : String(pin.createdAt),
    selector: anchor.selector || '',
    tag: '',
    outerHTML: '',
    anchors: {
      textSignature: anchor.elementText || '',
      id: idFromSelector,
      ariaLabel: ariaLabelFromSelector,
    },
    rect: hasRect
      ? { x: anchor.x, y: anchor.y, w: anchor.w, h: anchor.h, width: anchor.w, height: anchor.h }
      : null,
    img_url: pin.snapshotUrl || '',
    snapshot_url: '',
    type: 'feedback',
    thread: (pin.comments || []).map((comment) => {
      const authorName = describeAuthor(comment);
      return {
        pin_id: comment.id,
        text: comment.text || '',
        author: authorName,
        ts: comment.createdAt instanceof Date ? comment.createdAt.toISOString() : String(comment.createdAt),
        type: AI_AUTHOR.test(authorName) ? 'update' : 'reply',
        kind: comment.kind || PinCommentKind.COMMENT,
        version: '',
      };
    }),
  };
}

const feedbackSnippet = (pin: SlimPinWithComments): string =>
  (pin.text || '(image-only)').replace(/\n/g, ' ').slice(0, FEEDBACK_SNIPPET_LENGTH);

const hasAppliedUpdate = (pin: SlimPinWithComments): boolean =>
  pin.comments.some((comment) => comment.kind === PinCommentKind.UPDATE);

export const readIntentTags = (pin: Pick<SlimPinWithComments, 'intentTags'>): string[] =>
  (pin.intentTags as string[] | null) ?? [];

export const toFeedbackListItem = (pin: SlimPinWithComments, allowAutoFix: boolean) => {
  const anchor = readAnchor(pin);
  const view = toPinView(pin);
  return {
    pin_id: pin.id,
    author: describeAuthor(pin),
    text: feedbackSnippet(pin),
    route: routeType(view),
    clarity: pinClarity(view),
    selector: anchor.selector || pin.tag || null,
    status: pin.status,
    applied: pin.status === PinStatus.APPLIED || pin.status === PinStatus.VERIFIED || hasAppliedUpdate(pin),
    resolved: pin.status === PinStatus.VERIFIED,
    auto_fix_eligible: autoFixEligible(pin, allowAutoFix),
    ...(pin.aiStatus
      ? {
          ai_status: pin.aiStatus,
          ...(pin.aiStatusNote ? { ai_note: String(pin.aiStatusNote).slice(0, AI_NOTE_MAX_LENGTH) } : {}),
        }
      : {}),
    intent_tags: readIntentTags(pin),
    comments: pin.comments.filter((comment) => comment.kind !== PinCommentKind.UPDATE).length,
    evidence: [pin.snapshotUrl && 'screenshot', anchor.elementText && 'anchor-text'].filter(Boolean),
    created_at: pin.createdAt,
  };
};

export const toWatchItem = (pin: SlimPinWithComments) => ({
  pin_id: pin.id,
  author: describeAuthor(pin),
  text: feedbackSnippet(pin),
  selector: readAnchor(pin).selector || pin.tag || null,
  applied: pin.status === PinStatus.APPLIED || hasAppliedUpdate(pin),
  ...(pin.aiStatus === AiStatus.QUEUED && pin.aiStatusNote ? { retry_note: pin.aiStatusNote } : {}),
});

export function toProjectView(project: Pick<Project, 'slug' | 'name' | 'prototypeUrl'>) {
  return { slug: project.slug, name: project.name, prototype_url: project.prototypeUrl };
}
