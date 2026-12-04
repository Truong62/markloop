import { Injectable } from '@nestjs/common';
import { ActivityService } from 'src/activity/activity.service';
import { FeatureLockedException } from 'src/billing/billing.error';
import type { BillingContext } from 'src/billing/plan.service';
import { PlanService } from 'src/billing/plan.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { PlanTier } from 'src/shared/constants/plan.constants';
import { DEFAULT_CSS_LANG } from 'src/shared/constants/project.constants';
import { VersionStatus } from 'src/shared/constants/version.constants';
import { fetchHtml } from 'src/shared/fetch-html';
import { AccessService, type ProjectAccess } from 'src/shared/service/access.service';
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
import { type CreateVersionData, VersionRepository, type VersionWithAuthors } from './version.repo';

const EMPTY_DOC = '<!doctype html><html><body></body></html>';
const VERSION_ACCESS_ERRORS = {
  notFound: VersionProjectNotFoundException,
  forbidden: VersionForbiddenException,
};

interface StyleRefs {
  cssUrl: string | null;
  scssUrl: string | null;
  cssLang: string | null;
}

type SnapshotStyle =
  | { reuse: StyleRefs }
  | { css: string | null; scss: string | null; cssLang: string | null };

interface SnapshotRequest {
  projectId: string;
  html: string;
  style: SnapshotStyle;
  name: string | undefined;
  userId: string;
  autoApprove: boolean;
  billing: BillingContext | null;
}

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

  private async assertCanCreateVersion(
    workspaceId: string | null,
    ownerId: string | null,
  ): Promise<BillingContext | null> {
    if (!workspaceId && !ownerId) return null;
    const billingUserId = workspaceId ? '' : (ownerId ?? '');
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
      (access) => this.accessService.canView(access),
      VERSION_ACCESS_ERRORS,
    );
    const data = await this.versionRepository.findManyByProject(projectId);
    return { data };
  }

  async create(projectId: string, body: CreateVersionBodyType, userId: string) {
    await this.accessService.resolveOrThrow(
      projectId,
      userId,
      (access) => this.accessService.canEdit(access),
      VERSION_ACCESS_ERRORS,
    );

    const project = await this.versionRepository.findProject(projectId);
    if (!project) throw VersionProjectNotFoundException;

    const billing = await this.assertCanCreateVersion(project.workspaceId, project.ownerId);

    const html = await this.resolveHtml(project.prototypeUrl, body.html);
    const shouldReuseCurrentStyle = body.css === undefined && body.scss === undefined;
    return this.snapshot({
      projectId,
      html,
      style: shouldReuseCurrentStyle
        ? { reuse: { cssUrl: project.cssUrl, scssUrl: project.scssUrl, cssLang: project.cssLang } }
        : { css: body.css ?? null, scss: body.scss ?? null, cssLang: body.cssLang ?? null },
      name: body.name,
      userId,
      autoApprove: project.autoApprove,
      billing,
    });
  }

  private async snapshot(request: SnapshotRequest): Promise<VersionWithAuthors> {
    const { projectId, html, style, name, userId, autoApprove, billing } = request;
    const htmlUrl = await this.storageService.uploadHtml(html, billing);
    const styleRefs = await this.resolveStyleRefs(style, billing);

    const version = await this.createVersionOrDiscardUploads(
      {
        projectId,
        name,
        htmlUrl,
        ...styleRefs,
        authorId: userId,
        autoApprove: autoApprove ? { reviewedById: userId } : undefined,
      },
      'reuse' in style ? [htmlUrl] : [htmlUrl, styleRefs.cssUrl, styleRefs.scssUrl],
    );
    if (version.status === VersionStatus.APPROVED) this.realtimeGateway.emitPrototypeUpdated(projectId);
    this.activityService.log(userId, 'version.create', {
      targetType: 'version',
      targetId: version.id,
      metadata: { projectId },
    });
    return version;
  }

  private async resolveStyleRefs(style: SnapshotStyle, billing: BillingContext | null): Promise<StyleRefs> {
    if ('reuse' in style) return style.reuse;
    const cssUrl = style.css?.trim() ? await this.storageService.uploadCss(style.css, billing) : null;
    const scssUrl = style.scss?.trim() ? await this.storageService.uploadScss(style.scss, billing) : null;
    return { cssUrl, scssUrl, cssLang: cssUrl || scssUrl ? (style.cssLang ?? DEFAULT_CSS_LANG) : null };
  }

  private async createVersionOrDiscardUploads(
    data: CreateVersionData,
    uploadedUrls: (string | null)[],
  ): Promise<VersionWithAuthors> {
    try {
      return await this.versionRepository.createNext(data);
    } catch (error) {
      await this.discardUploads(uploadedUrls);
      throw error;
    }
  }

  private async discardUploads(urls: (string | null)[]): Promise<void> {
    await Promise.all(
      urls
        .filter((url): url is string => !!url)
        .map((url) => this.storageService.deleteByPublicUrl(url).catch(() => undefined)),
    );
  }

  private async getVersionWithAccess(
    versionId: string,
    userId: string,
    isAllowed: (access: ProjectAccess) => boolean,
  ): Promise<VersionWithAuthors> {
    const version = await this.versionRepository.findById(versionId);
    if (!version) throw VersionNotFoundException;
    await this.accessService.resolveOrThrow(version.projectId, userId, isAllowed, VERSION_ACCESS_ERRORS);
    return version;
  }

  private async getReviewableVersion(versionId: string, userId: string) {
    const version = await this.getVersionWithAccess(versionId, userId, (access) =>
      this.accessService.isOwner(access),
    );
    if (version.status !== VersionStatus.REVIEW) throw VersionNotInReviewException;
    return version;
  }

  async submitForReview(versionId: string, userId: string) {
    const version = await this.getVersionWithAccess(versionId, userId, (access) =>
      this.accessService.canEdit(access),
    );
    if (version.status !== VersionStatus.DRAFT) throw VersionNotDraftException;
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
    const source = await this.getVersionWithAccess(versionId, userId, (access) =>
      this.accessService.canEdit(access),
    );
    if (source.status !== VersionStatus.APPROVED) throw VersionNotApprovedException;
    if (!source.htmlUrl) throw VersionNoSourceException;
    const project = await this.versionRepository.findProject(source.projectId);
    if (!project) throw VersionProjectNotFoundException;
    const billing = await this.assertCanCreateVersion(project.workspaceId, project.ownerId);
    const html = await this.resolveHtml(source.htmlUrl);
    return this.snapshot({
      projectId: source.projectId,
      html,
      style: { reuse: { cssUrl: source.cssUrl, scssUrl: source.scssUrl, cssLang: source.cssLang } },
      name: `Restored from v${source.n}`,
      userId,
      autoApprove: project.autoApprove,
      billing,
    });
  }
}
