import { Injectable } from '@nestjs/common';
import { toPinView, toProjectView } from 'src/mcp/mcp-pin-view';
import {
  retrieveFixes as _retrieveFixes,
  retrieveNegatives as _retrieveNegatives,
  autoTags,
  buildPrompt,
  pinClarity,
  routeType,
  routeTypeConfidence,
  scoreHint,
  scorePrompt,
  suggestTags,
  TAG_GROUPS,
  weakestAxis,
} from 'src/mcp/prompt/prompt';
import { PinRepository } from 'src/pin/pin.repo';
import { ProjectRepository } from 'src/project/project.repo';
import { AccessService } from 'src/shared/service/access.service';
import { PromptForbiddenException, PromptProjectNotFoundException } from './prompt.error';
import type { BuildPromptBodyType } from './prompt.model';

// prompt.ts is @ts-nocheck → the inferred type of the `type` param narrows to null. Re-cast to the correct signature.
type Retrieve = (text: string, k?: number, type?: string | null) => unknown[];
const retrieveFixes = _retrieveFixes as Retrieve;
const retrieveNegatives = _retrieveNegatives as Retrieve;

const MIN_RETRIEVAL_TEXT_LENGTH = 8;
const RETRIEVAL_LIMIT = 5;
const PROMPT_ACCESS_ERRORS = {
  notFound: PromptProjectNotFoundException,
  forbidden: PromptForbiddenException,
};

@Injectable()
export class PromptService {
  constructor(
    private readonly pinRepo: PinRepository,
    private readonly projectRepo: ProjectRepository,
    private readonly accessService: AccessService,
  ) {}

  async getSignals(projectId: string, userId?: string) {
    await this.accessService.resolveOrThrow(
      projectId,
      userId,
      (access) => this.accessService.canView(access),
      PROMPT_ACCESS_ERRORS,
    );
    const pins = await this.pinRepo.findManyByProject(projectId);
    return {
      tagGroups: TAG_GROUPS,
      pins: pins.map(toPinView).map((pinView) => {
        const routedType = routeType(pinView);
        const routeConfidence = routeTypeConfidence(pinView);
        const text = (pinView.text || '').trim();
        const isRetrievable = text.length >= MIN_RETRIEVAL_TEXT_LENGTH;
        return {
          pin_id: pinView.pin_id,
          routeType: routedType,
          confidence: routeConfidence.confidence,
          confidenceReason: routeConfidence.reason,
          clarity: pinClarity(pinView),
          similar: isRetrievable ? retrieveFixes(text, RETRIEVAL_LIMIT, routedType).length : 0,
          negatives: isRetrievable ? retrieveNegatives(text, RETRIEVAL_LIMIT, routedType).length : 0,
          suggested: suggestTags(pinView),
          auto: autoTags(pinView),
        };
      }),
    };
  }

  async build(projectId: string, body: BuildPromptBodyType, userId?: string) {
    await this.accessService.resolveOrThrow(
      projectId,
      userId,
      (access) => this.accessService.canView(access),
      PROMPT_ACCESS_ERRORS,
    );
    const project = await this.projectRepo.findById(projectId);
    if (!project) throw PromptProjectNotFoundException;

    const pinViews = (await this.pinRepo.findManyByProject(projectId)).map(toPinView);
    const pinTags = body.pinTags || {};
    const prompt =
      buildPrompt(
        toProjectView(project),
        pinViews,
        body.pinIds,
        new Set(body.commentIds || []),
        '',
        pinTags,
      ) || '';
    const selectedViews = pinViews.filter((pinView) => body.pinIds.includes(pinView.pin_id));
    const score = selectedViews.length ? scorePrompt(selectedViews, pinTags) : null;
    const perPin: Record<string, number> = {};
    for (const pinView of selectedViews) {
      const pinScore = scorePrompt([pinView], pinTags) as { overall: number } | null;
      if (pinScore) perPin[pinView.pin_id] = pinScore.overall;
    }
    return {
      prompt,
      score,
      perPin,
      hint: score ? scoreHint(score) : '',
      weakest: score ? weakestAxis(score).key : null,
    };
  }
}
