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

const ERR = { notFound: PromptProjectNotFoundException, forbidden: PromptForbiddenException };

@Injectable()
export class PromptService {
  constructor(
    private readonly pinRepo: PinRepository,
    private readonly projectRepo: ProjectRepository,
    private readonly accessService: AccessService,
  ) {}

  async signals(projectId: string, userId?: string) {
    await this.accessService.resolveOrThrow(projectId, userId, (a) => this.accessService.canView(a), ERR);
    const pins = await this.pinRepo.findManyByProject(projectId);
    return {
      tagGroups: TAG_GROUPS,
      pins: pins.map(toPinView).map((v) => {
        const rt = routeType(v);
        const rc = routeTypeConfidence(v);
        const text = (v.text || '').trim();
        return {
          pin_id: v.pin_id,
          routeType: rt,
          confidence: rc.confidence,
          confidenceReason: rc.reason,
          clarity: pinClarity(v),
          similar: text.length >= 8 ? retrieveFixes(text, 5, rt).length : 0,
          negatives: text.length >= 8 ? retrieveNegatives(text, 5, rt).length : 0,
          suggested: suggestTags(v),
          auto: autoTags(v),
        };
      }),
    };
  }

  async build(projectId: string, body: BuildPromptBodyType, userId?: string) {
    await this.accessService.resolveOrThrow(projectId, userId, (a) => this.accessService.canView(a), ERR);
    const project = await this.projectRepo.findById(projectId);
    if (!project) throw PromptProjectNotFoundException;

    const views = (await this.pinRepo.findManyByProject(projectId)).map(toPinView);
    const pinTags = body.pinTags || {};
    const prompt =
      buildPrompt(toProjectView(project), views, body.pinIds, new Set(body.commentIds || []), '', pinTags) ||
      '';
    const selViews = views.filter((v) => body.pinIds.includes(v.pin_id));
    const score = selViews.length ? scorePrompt(selViews, pinTags) : null;
    const perPin: Record<string, number> = {};
    for (const v of selViews) {
      const s = scorePrompt([v], pinTags) as { overall: number } | null;
      if (s) perPin[v.pin_id] = s.overall;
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
