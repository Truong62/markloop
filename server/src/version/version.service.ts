import { Injectable } from '@nestjs/common';
import { ActivityService } from 'src/activity/activity.service';
import { FeatureLockedException } from 'src/billing/billing.error';
import type { BillingContext } from 'src/billing/plan.service';
import { PlanService } from 'src/billing/plan.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { PlanTier } from 'src/shared/constants/plan.constants';
import { VersionStatus } from 'src/shared/constants/version.constants';
import { fetchHtml } from 'src/shared/fetch-html';
import { AccessService } from 'src/shared/service/access.service';
import { StorageService } from 'src/storage/storage.service';
import {
  VersionForbiddenException,
  VersionNoSourceException,
  VersionNotApprovedException,
  VersionNotDraftException,
  VersionNotFoundException,
  VersionNotInReviewException,
  VersionProjectNotFoundException,
} from './version.error';
import type { CreateVersionBodyType, ReviewVersionBodyType } from './version.model';
import { VersionRepository, type VersionWithAuthors } from './version.repo';

const EMPTY_DOC = '<!doctype html><html><body></body></html>';
const VERSION_ERR = {
  notFound: VersionProjectNotFoundException,
  forbidden: VersionForbiddenException,
};

@Injectable()
export class VersionService {
  constructor(
    private readonly versionRepository: VersionRepository,
    private readonly storageService: StorageService,
    private readonly accessService: AccessService,
    private readonly planService: PlanService,
    private readonly realtimeGateway: RealtimeGateway,
    private readonly activityService: ActivityService,
  ) {}

  private async assertCanCreateVersion(workspaceId: string | null, ownerId: string | null) {
    // Standalone projects bill by owner; projects in a workspace bill by workspace.
    const billingUserId = workspaceId ? '' : (ownerId ?? '');
    if (!workspaceId && !ownerId) return null; // legacy guest pool — not gated.
    const billing = await this.planService.resolveContext(billingUserId, workspaceId);
    if (!this.planService.canUseFeature(billing, 'canCreateVersion')) {
      throw new FeatureLockedException({ metric: 'version', requiredTier: PlanTier.PRO });
    }
    return billing;
  }

  private async resolveHtml(prototypeUrl: string, html?: string): Promise<string> {
    if (html) return html;
    if (!prototypeUrl) return EMPTY_DOC;
    const fetched = await fetchHtml(prototypeUrl);
    if (fetched == null) throw VersionNoSourceException;
    return fetched;
  }

  async list(projectId: string, userId?: string) {
    await this.accessService.resolveOrThrow(
      projectId,
      userId,
      (a) => this.accessService.canView(a),
      VERSION_ERR,
    );
    const data = await this.versionRepository.findManyByProject(projectId);
    return { data };
  }

  async create(projectId: string, body: CreateVersionBodyType, userId: string) {
    await this.accessService.resolveOrThrow(
      projectId,
      userId,
      (a) => this.accessService.canEdit(a),
      VERSION_ERR,
    );

    const project = await this.versionRepository.findProject(projectId);
    if (!project) throw VersionProjectNotFoundException;

    const billing = await this.assertCanCreateVersion(project.workspaceId, project.ownerId);

    const html = await this.resolveHtml(project.prototypeUrl, body.html);
    const css = body.css !== undefined ? body.css : null;
    const scss = body.scss !== undefined ? body.scss : null;
    const cssLang = body.cssLang ?? null;
    const keepCurrent = body.css === undefined && body.scss === undefined;
    return this.snapshot(
      projectId,
      html,
      {
        css,
        scss,
        cssLang,
        reuse: keepCurrent
          ? { cssUrl: project.cssUrl, scssUrl: project.scssUrl, cssLang: project.cssLang }
          : undefined,
      },
      body.name,
      userId,
      project.autoApprove,
      billing,
    );
  }

  private async snapshot(
    projectId: string,
    html: string,
    style: {
      css: string | null;
      scss: string | null;
      cssLang: string | null;
      reuse?: { cssUrl: string | null; scssUrl: string | null; cssLang: string | null };
    },
    name: string | undefined,
    userId: string,
    autoApprove: boolean,
    billing?: BillingContext | null,
  ) {
    const ctx = billing ?? undefined;
    const htmlUrl = await this.storageService.uploadHtml(html, ctx);

    let cssUrl: string | null;
    let scssUrl: string | null;
    let cssLang: string | null;
    if (style.reuse) {
      ({ cssUrl, scssUrl, cssLang } = style.reuse);
    } else {
      cssUrl = style.css?.trim() ? await this.storageService.uploadCss(style.css, ctx) : null;
      scssUrl = style.scss?.trim() ? await this.storageService.uploadScss(style.scss, ctx) : null;
      cssLang = cssUrl || scssUrl ? (style.cssLang ?? 'css') : null;
    }

    let version: VersionWithAuthors;
    try {
      version = await this.versionRepository.createNext({
        projectId,
        name,
        htmlUrl,
        cssUrl,
        scssUrl,
        cssLang,
        authorId: userId,
        autoApprove: autoApprove ? { reviewedById: userId } : undefined,
      });
    } catch (error) {
      // DB write failed after the uploads → best-effort delete the just-uploaded objects so they don't
      // orphan in storage. Reused style URLs belong to older versions and must NOT be deleted.
      const uploaded = [htmlUrl, ...(style.reuse ? [] : [cssUrl, scssUrl])];
      await Promise.all(
        uploaded
          .filter((url): url is string => !!url)
          .map((url) => this.storageService.deleteByPublicUrl(url).catch(() => undefined)),
      );
      throw error;
    }
    // Auto-approve published live → project.prototypeUrl changed; tell open viewers to reload the iframe.
    if (version.status === VersionStatus.APPROVED) this.realtimeGateway.emitPrototypeUpdated(projectId);
    this.activityService.log(userId, 'version.create', {
      targetType: 'version',
      targetId: version.id,
      metadata: { projectId },
    });
    return version;
  }

  private async getEditableVersion(versionId: string, userId: string) {
    const version = await this.versionRepository.findById(versionId);
    if (!version) throw VersionNotFoundException;
    await this.accessService.resolveOrThrow(
      version.projectId,
      userId,
      (a) => this.accessService.canEdit(a),
      VERSION_ERR,
    );
    return version;
  }

  private async getReviewableVersion(versionId: string, userId: string) {
    const version = await this.versionRepository.findById(versionId);
    if (!version) throw VersionNotFoundException;
    await this.accessService.resolveOrThrow(
      version.projectId,
      userId,
      (a) => this.accessService.isOwner(a),
      VERSION_ERR,
    );
    if (version.status !== VersionStatus.REVIEW) throw VersionNotInReviewException;
    return version;
  }

  async submitForReview(versionId: string, userId: string) {
    const version = await this.getEditableVersion(versionId, userId);
    if (version.status !== VersionStatus.DRAFT) throw VersionNotDraftException;
    // Conditional write: a duplicate submit racing an approval could otherwise demote an APPROVED version
    // back to REVIEW (read-then-write window). Mirrors updateStatusIfInReview.
    const submitted = await this.versionRepository.submitIfDraft(versionId);
    if (!submitted) throw VersionNotDraftException;
    return submitted;
  }

  async approve(versionId: string, body: ReviewVersionBodyType, userId: string) {
    await this.getReviewableVersion(versionId, userId);
    const approved = await this.versionRepository.approveAndPublish(versionId, {
      reviewedById: userId,
      reviewedAt: new Date(),
      reviewNote: body.note,
    });
    if (!approved) throw VersionNotInReviewException;
    // Approval publishes the version live (project.prototypeUrl updated) → reload open iframes.
    this.realtimeGateway.emitPrototypeUpdated(approved.projectId);
    this.activityService.log(userId, 'version.approve', {
      targetType: 'version',
      targetId: versionId,
      metadata: { projectId: approved.projectId },
    });
    return approved;
  }

  async deny(versionId: string, body: ReviewVersionBodyType, userId: string) {
    await this.getReviewableVersion(versionId, userId);
    const denied = await this.versionRepository.denyIfInReview(versionId, {
      reviewedById: userId,
      reviewedAt: new Date(),
      reviewNote: body.note,
    });
    if (!denied) throw VersionNotInReviewException;
    this.activityService.log(userId, 'version.deny', {
      targetType: 'version',
      targetId: versionId,
      metadata: { projectId: denied.projectId },
    });
    return denied;
  }

  async rollback(versionId: string, userId: string) {
    const source = await this.getEditableVersion(versionId, userId);
    // Only restore from an APPROVED version — otherwise a DENIED/REVIEW/DRAFT version's HTML could be
    // auto-published (especially with autoApprove on), bypassing the review gate.
    if (source.status !== VersionStatus.APPROVED) throw VersionNotApprovedException;
    if (!source.htmlUrl) throw VersionNoSourceException;
    const project = await this.versionRepository.findProject(source.projectId);
    if (!project) throw VersionProjectNotFoundException;
    const billing = await this.assertCanCreateVersion(project.workspaceId, project.ownerId);
    const html = await this.resolveHtml(source.htmlUrl);
    return this.snapshot(
      source.projectId,
      html,
      {
        css: null,
        scss: null,
        cssLang: null,
        reuse: { cssUrl: source.cssUrl, scssUrl: source.scssUrl, cssLang: source.cssLang },
      },
      `Restored from v${source.n}`,
      userId,
      project.autoApprove,
      billing,
    );
  }
}
