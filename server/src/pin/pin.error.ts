import { ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

export const PinNotFoundException = new NotFoundException('Pin not found');

export const PinProjectNotFoundException = new NotFoundException('Project not found');

export const PinForbiddenException = new ForbiddenException(
  'You do not have permission to manage feedback on this project',
);

export const PinInvalidTransitionException = new UnprocessableEntityException(
  'Invalid status transition for the pin lifecycle',
);

export const PinInvalidReferenceException = new UnprocessableEntityException(
  'Invalid reference (version/comment does not belong to this project/pin)',
);

export const PinAgentTagForbiddenException = new ForbiddenException(
  'Only editors or the owner can tag an agent to auto-fix feedback',
);

// A human reviewer may only re-queue (QUEUED) or give up (FAILED). The in-flight (WORKING/FINISHING) and
// completion (APPLIED) states are reported by the agent itself, not set by hand.
export const PinAiStatusForbiddenException = new ForbiddenException(
  'Only QUEUED (retry) or FAILED can be set manually; other AI states are agent-driven',
);
