import { Injectable } from '@nestjs/common';
import type { ProjectMember } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import { QuotaExceededException } from 'src/billing/billing.error';
import { PlanService } from 'src/billing/plan.service';
import { InviteService } from 'src/invite/invite.service';
import {
  DEFAULT_CSS_LANG,
  type ProjectMemberRole,
  ProjectSourceType,
} from 'src/shared/constants/project.constants';
import { WorkspaceRole } from 'src/shared/constants/workspace.constants';
import { extractOgImage, fetchOgImage } from 'src/shared/extract-og-image';
import { fetchHtml } from 'src/shared/fetch-html';
import { buildListMeta } from 'src/shared/models/pagination.model';
import { isUniqueViolation } from 'src/shared/prisma-error.helper';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { sanitizeExternalHtml } from 'src/shared/sanitize-external-html';
import { AccessService, type EffectiveRole, type ProjectAccess } from 'src/shared/service/access.service';
import { StorageService } from 'src/storage/storage.service';
import {
  CannotInviteOwnerException,
  ProjectForbiddenException,
  ProjectMemberAlreadyExistsException,
  ProjectMemberNotFoundException,
  ProjectNotFoundException,
  ProjectSlugAlreadyExistsException,
  WorkspaceEditorRoleRequiredException,
  WorkspaceNotAccessibleException,
} from './project.error';
import type {
  CreateProjectBodyType,
  CreateProjectLinkBodyType,
  InviteProjectMemberBodyType,
  ProjectListQuery,
  UpdateProjectBodyType,
  UpdateProjectMemberRoleBodyType,
  ValidateSourceReason,
} from './project.model';
import { ProjectRepository, type ProjectWithRelations } from './project.repo';
import { injectBridge } from './prototype-bridge';

const EMPTY_SOURCE = '<!doctype html>\n<html>\n<body>\n\n</body>\n</html>';
const EMPTY_PROTOTYPE_HTML =
  '<!doctype html><html lang="vi"><head><meta charset="utf-8"></head><body style="font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;color:#71717a">Prototype chưa có nội dung. Chờ AI publish.</body></html>';
const PROTOTYPE_UNAVAILABLE_HTML =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body style="font-family:system-ui;padding:40px;color:#71717a">Couldn&#39;t load the prototype from its source.</body></html>';

const PROTOTYPE_CACHE_TTL_MS = 60_000;
const PROTOTYPE_CACHE_MAX_ENTRIES = 200;
const PROJECTS_QUOTA_METRIC = 'projects';
const SOURCE_TITLE_MAX_LENGTH = 200;

interface ProjectSourceFields {
  prototypeUrl: string;
  cssUrl: string | null;
  scssUrl: string | null;
  cssLang: string | null;
  originalUrl: string | null;
  thumbnail: string | null;
}

const EMPTY_SOURCE_FIELDS: ProjectSourceFields = {
  prototypeUrl: '',
  cssUrl: null,
  scssUrl: null,
  cssLang: null,
  originalUrl: null,
  thumbnail: null,
};

// Bỏ email khỏi owner/member trước khi trả ra ngoài — email là PII, không phơi cho người chỉ VIEW.
const omitEmail = <T extends { email?: string }>(u: T | null) => {
  if (!u) return u;
  const rest = { ...u };
  delete rest.email;
  return rest;
};

const stripEmails = <
  P extends {
    owner: { email?: string } | null;
    members: { user: { email?: string } | null }[];
  },
>(
  withRole: P,
) => ({
  ...withRole,
  owner: omitEmail(withRole.owner),
  members: withRole.members.map((m) => ({ ...m, user: omitEmail(m.user) })),
});

function prependSpaNotice(html: string): string {
  const banner =
    '<div style="font-family:system-ui;background:#fef3c7;color:#92400e;padding:12px 16px;' +
    'border-bottom:1px solid #fcd34d;font-size:13px;line-height:1.5">' +
    'Trang này dựng nội dung bằng JavaScript (SPA) nên khi bỏ JS sẽ không hiển thị. ' +
    'Hãy dùng nguồn <b>HTML</b> tĩnh để feedback, hoặc dán URL của một trang HTML thường.' +
    '</div>';
  return /<body[^>]*>/i.test(html) ? html.replace(/(<body[^>]*>)/i, `$1${banner}`) : `${banner}${html}`;
}

function injectStylesheetLink(html: string, cssUrl: string | null): string {
  if (!cssUrl) return html;
  const href = cssUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const link = `<link rel="stylesheet" href="${href}">`;
  return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${link}</head>`) : `${link}${html}`;
}

async function sanitizeUrlSourcedHtml(project: ProjectWithRelations, html: string): Promise<string> {
  if (project.sourceType !== ProjectSourceType.URL) return html;
  const baseUrl = project.originalUrl ?? project.prototypeUrl;
  const { html: cleaned, isEmptyShell } = await sanitizeExternalHtml(html, baseUrl);
  return isEmptyShell ? prependSpaNotice(cleaned) : cleaned;
}

@Injectable()
export class ProjectService {
  private readonly prototypeCache = new Map<string, { html: string; expires: number }>();

  constructor(
    private readonly projectRepository: ProjectRepository,
    private readonly storageService: StorageService,
    private readonly sharedUserRepository: SharedUserRepository,
    private readonly accessService: AccessService,
    private readonly planService: PlanService,
    private readonly activityService: ActivityService,
    private readonly inviteService: InviteService,
  ) {}

  private async assertAccess(
    projectId: string,
    userId: string | undefined,
    can: (access: ProjectAccess) => boolean,
  ): Promise<ProjectAccess> {
    const access = await this.accessService.resolve(projectId, userId);
    if (!access || !can(access)) throw ProjectForbiddenException;
    return access;
  }

  private async assertCanViewWithRole(
    project: ProjectWithRelations,
    userId?: string,
  ): Promise<ProjectWithRelations & { myRole: EffectiveRole }> {
    const { role } = await this.assertAccess(project.id, userId, (access) =>
      this.accessService.canView(access),
    );
    return { ...project, myRole: role };
  }

  async list(userId: string, query: ProjectListQuery) {
    const { ids, total } = await this.projectRepository.findPageForUser(userId, query);
    const projects = await this.projectRepository.findManyByIds(ids);
    const projectById = new Map(projects.map((project) => [project.id, project]));
    const orderedProjects = ids
      .map((id) => projectById.get(id))
      .filter((project): project is ProjectWithRelations => !!project);

    const statsByProject = await this.projectRepository.countPinStatsByProject(ids);
    return {
      data: orderedProjects.map((project) => ({ ...project, stats: statsByProject.get(project.id) })),
      meta: buildListMeta(query.page, query.limit, total),
    };
  }

  async getById(id: string, userId: string) {
    const project = await this.projectRepository.findById(id);
    if (!project) throw ProjectNotFoundException;
    const withRole = await this.assertCanViewWithRole(project, userId);
    return stripEmails(withRole);
  }

  async getBySlug(slug: string, userId?: string) {
    const project = await this.projectRepository.findBySlugWithRelations(slug);
    if (!project) throw ProjectNotFoundException;
    const withRole = await this.assertCanViewWithRole(project, userId);
    return stripEmails(withRole);
  }

  async getPrototypeHtml(
    id: string,
    userId: string | undefined,
    nonce: string,
  ): Promise<{ html: string; scriptsExecutable: boolean }> {
    const project = await this.projectRepository.findById(id);
    if (!project) throw ProjectNotFoundException;
    await this.assertAccess(id, userId, (access) => this.accessService.canView(access));

    const scriptsExecutable = project.sourceType !== ProjectSourceType.URL;
    const prepared = await this.buildPreparedPrototype(project);
    const html = scriptsExecutable
      ? prepared.replace(/<script\b(?![^>]*\bnonce=)/gi, `<script nonce="${nonce}"`)
      : prepared;
    return { html: injectBridge(html, nonce), scriptsExecutable };
  }

  private async buildPreparedPrototype(project: ProjectWithRelations): Promise<string> {
    if (!project.prototypeUrl) return EMPTY_PROTOTYPE_HTML;

    const cacheKey = `${project.prototypeUrl} ${project.cssUrl ?? ''} ${project.originalUrl ?? ''}`;
    const now = Date.now();
    const cached = this.prototypeCache.get(cacheKey);
    if (cached && cached.expires > now) return cached.html;

    const fetched = await fetchHtml(project.prototypeUrl);
    if (fetched == null) return injectStylesheetLink(PROTOTYPE_UNAVAILABLE_HTML, project.cssUrl);

    const sanitized = await sanitizeUrlSourcedHtml(project, fetched);
    const html = injectStylesheetLink(sanitized, project.cssUrl);
    this.cachePrototype(cacheKey, html, now);
    return html;
  }

  private cachePrototype(cacheKey: string, html: string, now: number): void {
    if (this.prototypeCache.size >= PROTOTYPE_CACHE_MAX_ENTRIES) this.evictPrototypeCache(now);
    this.prototypeCache.set(cacheKey, { html, expires: now + PROTOTYPE_CACHE_TTL_MS });
  }

  private evictPrototypeCache(now: number): void {
    for (const [cacheKey, entry] of this.prototypeCache) {
      if (entry.expires <= now) this.prototypeCache.delete(cacheKey);
    }
    if (this.prototypeCache.size < PROTOTYPE_CACHE_MAX_ENTRIES) return;
    const oldestKey = this.prototypeCache.keys().next().value as string | undefined;
    if (oldestKey !== undefined) this.prototypeCache.delete(oldestKey);
  }

  async getSource(
    id: string,
    userId?: string,
  ): Promise<{ html: string; css: string; scss: string | null; cssLang: string | null }> {
    const project = await this.projectRepository.findById(id);
    if (!project) throw ProjectNotFoundException;
    await this.assertAccess(id, userId, (access) => this.accessService.canEdit(access));

    const html = project.prototypeUrl
      ? ((await fetchHtml(project.prototypeUrl)) ?? EMPTY_SOURCE)
      : EMPTY_SOURCE;
    const css = project.cssUrl ? ((await fetchHtml(project.cssUrl)) ?? '') : '';
    const scss = project.scssUrl ? ((await fetchHtml(project.scssUrl)) ?? null) : null;
    return { html, css, scss, cssLang: project.cssLang ?? null };
  }

  async validateSource(url: string): Promise<{ ok: boolean; reason?: ValidateSourceReason; title?: string }> {
    const html = await fetchHtml(url);
    if (html == null) return { ok: false, reason: 'unreachable' };
    if (!/<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>]/i.test(html)) {
      return { ok: false, reason: 'not_html' };
    }
    const title = html
      .match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
      ?.replace(/\s+/g, ' ')
      .trim();
    return title ? { ok: true, title: title.slice(0, SOURCE_TITLE_MAX_LENGTH) } : { ok: true };
  }

  async create(body: CreateProjectBodyType, userId: string) {
    const existing = await this.projectRepository.findBySlug(body.slug);
    if (existing) throw ProjectSlugAlreadyExistsException;
    if (body.workspaceId) await this.assertWorkspaceEditor(body.workspaceId, userId);
    await this.assertProjectQuota(userId, body.workspaceId);

    const source = await this.prepareSource(body);
    const project = await this.projectRepository.create({
      name: body.name,
      slug: body.slug,
      sourceType: body.sourceType,
      ...source,
      visibility: body.visibility,
      workspaceId: body.workspaceId ?? null,
      ownerId: userId,
    });
    await this.activityService.log(userId, 'project.create', {
      targetType: 'project',
      targetId: project.id,
      metadata: { workspaceId: body.workspaceId ?? null },
    });
    return project;
  }

  private async assertWorkspaceEditor(workspaceId: string, userId: string): Promise<void> {
    const member = await this.projectRepository.findWorkspaceMember(workspaceId, userId);
    if (!member) throw WorkspaceNotAccessibleException;
    if (member.role !== WorkspaceRole.OWNER && member.role !== WorkspaceRole.EDITOR) {
      throw WorkspaceEditorRoleRequiredException;
    }
  }

  private async assertProjectQuota(userId: string, workspaceId?: string | null): Promise<void> {
    const billing = await this.planService.resolveContext(userId, workspaceId);
    const quota = await this.planService.checkQuota(billing, PROJECTS_QUOTA_METRIC);
    if (quota.ok) return;
    throw new QuotaExceededException({
      metric: PROJECTS_QUOTA_METRIC,
      limit: quota.limit,
      used: quota.used,
      requiredTier: null,
    });
  }

  private async prepareSource(body: CreateProjectBodyType): Promise<ProjectSourceFields> {
    if (body.sourceType === ProjectSourceType.URL && body.prototypeUrl) {
      return {
        ...EMPTY_SOURCE_FIELDS,
        prototypeUrl: body.prototypeUrl,
        originalUrl: body.prototypeUrl,
        thumbnail: await fetchOgImage(body.prototypeUrl),
      };
    }
    if (body.sourceType === ProjectSourceType.HTML && body.html) {
      return this.uploadHtmlSource(body.html, body);
    }
    return EMPTY_SOURCE_FIELDS;
  }

  private async uploadHtmlSource(html: string, body: CreateProjectBodyType): Promise<ProjectSourceFields> {
    const prototypeUrl = await this.storageService.uploadHtml(html);
    const cssUrl = body.css?.trim() ? await this.storageService.uploadCss(body.css) : null;
    const scssUrl = body.scss?.trim() ? await this.storageService.uploadScss(body.scss) : null;
    return {
      prototypeUrl,
      cssUrl,
      scssUrl,
      cssLang: cssUrl || scssUrl ? (body.cssLang ?? DEFAULT_CSS_LANG) : null,
      originalUrl: null,
      thumbnail: extractOgImage(html, prototypeUrl),
    };
  }

  private async getOwnedProjectOrThrow(id: string, userId: string) {
    const project = await this.projectRepository.findById(id);
    if (!project) throw ProjectNotFoundException;
    await this.assertAccess(id, userId, (access) => this.accessService.isOwner(access));
    return project;
  }

  async update(id: string, body: UpdateProjectBodyType, userId: string) {
    await this.getOwnedProjectOrThrow(id, userId);

    if (body.workspaceId) {
      const member = await this.projectRepository.findWorkspaceMember(body.workspaceId, userId);
      if (!member) throw WorkspaceNotAccessibleException;
    }

    return this.projectRepository.update(id, body);
  }

  async delete(id: string, userId: string) {
    await this.getOwnedProjectOrThrow(id, userId);
    await this.projectRepository.delete(id);
    return { message: 'Project deleted' };
  }

  async inviteMember(id: string, body: InviteProjectMemberBodyType, userId: string) {
    const project = await this.getOwnedProjectOrThrow(id, userId);

    const user = await this.sharedUserRepository.findUnique({ email: body.email });
    if (user) {
      const member = await this.addMember(project, user.id, body.role);
      return { member, invite: null };
    }

    const invite = await this.inviteService.issueEmailInvite({
      scope: { projectId: id },
      email: body.email,
      role: body.role,
      invitedBy: userId,
      pendingError: ProjectMemberAlreadyExistsException,
    });
    return { member: null, invite };
  }

  private async addMember(
    project: ProjectWithRelations,
    memberUserId: string,
    role: ProjectMemberRole,
  ): Promise<ProjectMember> {
    if (memberUserId === project.ownerId) throw CannotInviteOwnerException;
    const existing = await this.projectRepository.findMember(project.id, memberUserId);
    if (existing) throw ProjectMemberAlreadyExistsException;

    try {
      return await this.projectRepository.createMember({ projectId: project.id, userId: memberUserId, role });
    } catch (error) {
      if (isUniqueViolation(error)) throw ProjectMemberAlreadyExistsException;
      throw error;
    }
  }

  async getOrCreateProjectLink(id: string, body: CreateProjectLinkBodyType, userId: string) {
    await this.getOwnedProjectOrThrow(id, userId);
    return this.inviteService.getOrCreateLink({ projectId: id }, body.role, userId);
  }

  async listPendingInvites(id: string, userId: string) {
    await this.getOwnedProjectOrThrow(id, userId);
    const data = await this.inviteService.listPendingEmailInvites({ projectId: id });
    return { data };
  }

  private async getModifiableMemberOrThrow(id: string, memberUserId: string, userId: string) {
    await this.getOwnedProjectOrThrow(id, userId);
    const member = await this.projectRepository.findMember(id, memberUserId);
    if (!member) throw ProjectMemberNotFoundException;
    return member;
  }

  async updateMemberRole(
    id: string,
    memberUserId: string,
    body: UpdateProjectMemberRoleBodyType,
    userId: string,
  ) {
    const member = await this.getModifiableMemberOrThrow(id, memberUserId, userId);
    return this.projectRepository.updateMemberRole(member.id, body.role);
  }

  async removeMember(id: string, memberUserId: string, userId: string) {
    const member = await this.getModifiableMemberOrThrow(id, memberUserId, userId);
    await this.projectRepository.deleteMember(member.id);
    return { message: 'Member removed' };
  }
}
