import type { Project } from 'generated/prisma/client';
import type { SlimPinWithComments } from 'src/pin/pin.repo';
import { AiStatus } from 'src/shared/constants/pin.constants';

const AI_AUTHOR = /\bai\b|agent|claude|gpt|opus|sonnet|haiku|bot/i;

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

interface PinAnchor {
  selector?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  elementText?: string;
}

// Accepts the slim shape (no base64 imageUrl payloads) — full PinWithComments rows are a structural superset.
export function toPinView(pin: SlimPinWithComments) {
  const anchor = (pin.anchor as PinAnchor | null) || {};
  const authorName = pin.author?.name || pin.authorName || 'anon';
  const hasRect = !!(anchor.w || anchor.h);
  const sel = anchor.selector || '';
  const idFromSel = /#([A-Za-z0-9_-]+)/.exec(sel)?.[1] || '';
  const ariaFromSel = /\[aria-label=["']?([^"'\]]+)/.exec(sel)?.[1]?.trim() || '';
  return {
    pin_id: pin.id,
    text: pin.text || '',
    author: authorName,
    ts: pin.createdAt instanceof Date ? pin.createdAt.toISOString() : String(pin.createdAt),
    selector: anchor.selector || '',
    tag: '', // tên tag element không lưu ở v2 → để elemKind suy từ selector
    outerHTML: '', // v2 không snapshot outerHTML
    anchors: { textSignature: anchor.elementText || '', id: idFromSel, ariaLabel: ariaFromSel },
    rect: hasRect
      ? { x: anchor.x, y: anchor.y, w: anchor.w, h: anchor.h, width: anchor.w, height: anchor.h }
      : null,
    img_url: pin.snapshotUrl || '', // snapshotUrl của v2 = ảnh chụp chỗ feedback
    snapshot_url: '',
    type: 'feedback',
    thread: (pin.comments || []).map((c) => {
      const an = c.author?.name || c.authorName || 'anon';
      return {
        pin_id: c.id,
        text: c.text || '',
        author: an,
        ts: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
        type: AI_AUTHOR.test(an) ? 'update' : 'reply',
        // Persisted comment kind: "comment" (human reply) | "update" (applied-change note) | "question"
        // (ask_clarification). The prompt builder uses this to render a clarification question as a QUESTION
        // rather than mislabeling it as an applied update (author-based `type` alone can't tell them apart).
        kind: c.kind || 'comment',
        version: '',
      };
    }),
  };
}

export function toProjectView(project: Pick<Project, 'slug' | 'name' | 'prototypeUrl'>) {
  return { slug: project.slug, name: project.name, prototype_url: project.prototypeUrl };
}
