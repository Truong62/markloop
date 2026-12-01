import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { addDays } from 'date-fns';
import type { Invite, WorkspaceRole } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import { QuotaExceededException } from 'src/billing/billing.error';
import { PlanService } from 'src/billing/plan.service';
import envConfig from 'src/shared/config';
import { ProjectSourceType } from 'src/shared/constants/project.constants';
import { extractOgImage, fetchOgImage } from 'src/shared/extract-og-image';
import { fetchHtml } from 'src/shared/fetch-html';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { sanitizeExternalHtml } from 'src/shared/sanitize-external-html';
import { AccessService, type EffectiveRole } from 'src/shared/service/access.service';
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
  InviteProjectMemberBodyType,
  ProjectListQuery,
  UpdateProjectBodyType,
  UpdateProjectMemberRoleBodyType,
  ValidateSourceReason,
} from './project.model';
import { ProjectRepository, type ProjectWithRelations } from './project.repo';
import { injectBridge } from './prototype-bridge';

const EMPTY_SOURCE = '<!doctype html>\n<html>\n<body>\n\n</body>\n</html>';

// Bound leaked invites: email invites die after 7 days, shareable links after 30 (invite.service enforces expiresAt).
const EMAIL_INVITE_TTL_DAYS = 7;
const LINK_INVITE_TTL_DAYS = 30;

const isInviteExpired = (invite: Invite) =>
  invite.expiresAt !== null && invite.expiresAt.getTime() < Date.now();

const isUniqueViolation = (e: unknown) =>
  !!e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code === 'P2002';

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

@Injectable()
export class ProjectService {
  constructor(
    private readonly projectRepository: ProjectRepository,
    private readonly storageService: StorageService,
    private readonly sharedUserRepository: SharedUserRepository,
    private readonly accessService: AccessService,
    private readonly planService: PlanService,
    private readonly activityService: ActivityService,
  ) {}

  private async assertCanViewWithRole(
    project: ProjectWithRelations,
    userId?: string,
  ): Promise<ProjectWithRelations & { myRole: EffectiveRole }> {
    const access = await this.accessService.resolve(project.id, userId);
    if (!access || !this.accessService.canView(access)) throw ProjectForbiddenException;
    return { ...project, myRole: access.role };
  }

  async list(userId: string, query: ProjectListQuery) {
    const { ids, total } = await this.projectRepository.findPageForUser(userId, query);
    const projects = await this.projectRepository.findManyByIds(ids);
    const byId = new Map(projects.map((p) => [p.id, p]));
    const ordered = ids.map((id) => byId.get(id)).filter((p): p is (typeof projects)[number] => !!p);

    const statsMap = await this.projectRepository.statsForProjects(ids);
    const { page, limit } = query;
    return {
      data: ordered.map((p) => ({
        ...p,
        stats: statsMap.get(p.id) ?? { open: 0, total: 0, auto: 0, decide: 0 },
      })),
      meta: { page, limit, total, hasMore: page * limit < total },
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
    userId?: string,
    nonce?: string,
  ): Promise<{ html: string; scriptsExecutable: boolean }> {
    const project = await this.projectRepository.findById(id);
    if (!project) throw ProjectNotFoundException;
    const access = await this.accessService.resolve(id, userId);
    if (!access || !this.accessService.canView(access)) throw ProjectForbiddenException;

    // URL-sourced HTML is script-stripped by sanitizeExternalHtml. Only uploaded HTML keeps scripts, which we
    // re-nonce so they run — those are the prototypes where in-iframe JS could exfiltrate the viewer's token,
    // so the controller scopes img-src for them.
    const scriptsExecutable = project.sourceType !== ProjectSourceType.URL;
    let prepared = await this.buildPreparedPrototype(project);
    if (scriptsExecutable && nonce) {
      prepared = prepared.replace(/<script\b(?![^>]*\bnonce=)/gi, `<script nonce="${nonce}"`);
    }
    return { html: injectBridge(prepared, nonce), scriptsExecutable };
  }

  private readonly prototypeCache = new Map<string, { html: string; expires: number }>();
  private static readonly PROTOTYPE_TTL_MS = 60_000;
  private static readonly PROTOTYPE_CACHE_MAX = 200;

  private async buildPreparedPrototype(project: ProjectWithRelations): Promise<string> {
    if (!project.prototypeUrl) {
      return '<!doctype html><html lang="vi"><head><meta charset="utf-8"></head><body style="font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;color:#71717a">Prototype chưa có nội dung. Chờ AI publish.</body></html>';
    }

    const cacheKey = `${project.prototypeUrl} ${project.cssUrl ?? ''} ${project.originalUrl ?? ''}`;
    const now = Date.now();
    const hit = this.prototypeCache.get(cacheKey);
    if (hit && hit.expires > now) return hit.html;

    const fetched = await fetchHtml(project.prototypeUrl);
    let html =
      fetched ??
      '<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body style="font-family:system-ui;padding:40px;color:#71717a">Couldn&#39;t load the prototype from its source.</body></html>';

    if (project.sourceType === ProjectSourceType.URL && fetched != null) {
      // Resolve relative assets (e.g. /_next/static/...css) against the page's TRUE origin, not the
      // storage URL. After an AI patch the prototypeUrl points to our CDN snapshot; absolutizing there
      // would 404 every relative stylesheet → unstyled page. originalUrl is the page we captured from.
      const base = project.originalUrl ?? project.prototypeUrl;
      const { html: cleaned, isEmptyShell } = await sanitizeExternalHtml(html, base);
      html = isEmptyShell ? prependSpaNotice(cleaned) : cleaned;
    }

    if (project.cssUrl) {
      const href = project.cssUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const link = `<link rel="stylesheet" href="${href}">`;
      html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${link}</head>`) : `${link}${html}`;
    }

    if (fetched != null) {
      if (this.prototypeCache.size >= ProjectService.PROTOTYPE_CACHE_MAX) {
        for (const [k, v] of this.prototypeCache) {
          if (v.expires <= now) this.prototypeCache.delete(k);
        }
        if (this.prototypeCache.size >= ProjectService.PROTOTYPE_CACHE_MAX) {
          const oldest = this.prototypeCache.keys().next().value as string | undefined;
          if (oldest !== undefined) this.prototypeCache.delete(oldest);
        }
      }
      this.prototypeCache.set(cacheKey, { html, expires: now + ProjectService.PROTOTYPE_TTL_MS });
    }
    return html;
  }

  async getSource(
    id: string,
    userId?: string,
  ): Promise<{ html: string; css: string; scss: string | null; cssLang: string | null }> {
    const project = await this.projectRepository.findById(id);
    if (!project) throw ProjectNotFoundException;
    const access = await this.accessService.resolve(id, userId);
    if (!access || !this.accessService.canEdit(access)) throw ProjectForbiddenException;

    const html = project.prototypeUrl
      ? ((await fetchHtml(project.prototypeUrl)) ?? EMPTY_SOURCE)
      : EMPTY_SOURCE;
    const css = project.cssUrl ? ((await fetchHtml(project.cssUrl)) ?? '') : '';
    const scss = project.scssUrl ? ((await fetchHtml(project.scssUrl)) ?? null) : null;
    return { html, css, scss, cssLang: project.cssLang ?? null };
  }

  // Preflight for the onboarding "paste a URL" step, so a dead/blocked source is caught before create()
  // ever runs — the failure mode today is a project born with "Couldn't load the prototype from its source".
  // fetchHtml() only reports string | null (see src/shared/fetch-html.ts), so every fetch failure (SSRF-blocked,
  // timeout, non-2xx, too large, network error) collapses into the generic 'unreachable' bucket here.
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
    return title ? { ok: true, title: title.slice(0, 200) } : { ok: true };
  }

  async create(body: CreateProjectBodyType, userId: string) {
    const existing = await this.projectRepository.findBySlug(body.slug);
    if (existing) throw ProjectSlugAlreadyExistsException;

    if (body.workspaceId) {
      const member = await this.projectRepository.findWorkspaceMember(body.workspaceId, userId);
      if (!member) throw WorkspaceNotAccessibleException;
      // Workspace-scoped projects consume the WORKSPACE's quota (the owner pays) — a COMMENTER must not
      // be able to bill the workspace.
      if (member.role !== 'OWNER' && member.role !== 'EDITOR') throw WorkspaceEditorRoleRequiredException;
    }

    const billing = await this.planService.resolveContext(userId, body.workspaceId);
    const quota = await this.planService.checkQuota(billing, 'projects');
    if (!quota.ok) {
      throw new QuotaExceededException({
        metric: 'projects',
        limit: quota.limit,
        used: quota.used,
        requiredTier: null,
      });
    }

    let prototypeUrl: string;
    let originalUrl: string | null = null;
    let cssUrl: string | null = null;
    let scssUrl: string | null = null;
    let cssLang: string | null = null;
    let thumbnail: string | null = null;
    if (body.sourceType === ProjectSourceType.URL) {
      prototypeUrl = body.prototypeUrl!;
      originalUrl = body.prototypeUrl!;
      thumbnail = await fetchOgImage(prototypeUrl);
    } else if (body.sourceType === ProjectSourceType.HTML) {
      prototypeUrl = await this.storageService.uploadHtml(body.html!);
      if (body.css?.trim()) cssUrl = await this.storageService.uploadCss(body.css);
      if (body.scss?.trim()) scssUrl = await this.storageService.uploadScss(body.scss);
      cssLang = cssUrl || scssUrl ? (body.cssLang ?? 'css') : null;
      thumbnail = extractOgImage(body.html!, prototypeUrl);
    } else {
      prototypeUrl = '';
    }

    const project = await this.projectRepository.create({
      name: body.name,
      slug: body.slug,
      sourceType: body.sourceType,
      prototypeUrl,
      cssUrl,
      scssUrl,
      cssLang,
      originalUrl,
      thumbnail,
      visibility: body.visibility,
      workspaceId: body.workspaceId ?? null,
      ownerId: userId,
    });
    this.activityService.log(userId, 'project.create', {
      targetType: 'project',
      targetId: project.id,
      metadata: { workspaceId: body.workspaceId ?? null },
    });
    return project;
  }

  private async getOwnedProjectOrThrow(id: string, userId: string) {
    const project = await this.projectRepository.findById(id);
    if (!project) throw ProjectNotFoundException;
    const access = await this.accessService.resolve(id, userId);
    if (!access || !this.accessService.isOwner(access)) throw ProjectForbiddenException;
    return project;
  }

  async update(id: string, body: UpdateProjectBodyType, userId: string) {
    await this.getOwnedProjectOrThrow(id, userId);

    if (body.workspaceId) {
      const ok = await this.projectRepository.isWorkspaceMember(body.workspaceId, userId);
      if (!ok) throw WorkspaceNotAccessibleException;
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
      if (user.id === project.ownerId) throw CannotInviteOwnerException;
      const existing = await this.projectRepository.findMember(id, user.id);
      if (existing) throw ProjectMemberAlreadyExistsException;

      try {
        const member = await this.projectRepository.createMember({
          projectId: id,
          userId: user.id,
          role: body.role,
        });
        return { member, invite: null };
      } catch (e) {
        if (e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code === 'P2002') {
          throw ProjectMemberAlreadyExistsException;
        }
        throw e;
      }
    }

    const pending = await this.projectRepository.findPendingEmailInvite(id, body.email);
    if (pending) {
      // An expired pending invite must not block re-inviting — rotate it instead of throwing.
      if (!isInviteExpired(pending)) throw ProjectMemberAlreadyExistsException;
      const invite = await this.projectRepository.refreshInvite(pending.id, {
        token: this.generateToken(),
        expiresAt: addDays(new Date(), EMAIL_INVITE_TTL_DAYS),
        role: body.role,
      });
      return { member: null, invite };
    }

    const invite = await this.projectRepository.createInvite({
      projectId: id,
      email: body.email,
      role: body.role,
      token: this.generateToken(),
      isLink: false,
      invitedBy: userId,
      expiresAt: addDays(new Date(), EMAIL_INVITE_TTL_DAYS),
    });
    return { member: null, invite };
  }

  async getOrCreateProjectLink(id: string, body: { role?: WorkspaceRole }, userId: string) {
    await this.getOwnedProjectOrThrow(id, userId);

    const link = await this.ensureActiveLink(id, body.role, userId);
    return {
      token: link.token,
      url: `${envConfig.FRONTEND_URL}/invite/${link.token}`,
      role: link.role,
    };
  }

  private async ensureActiveLink(
    projectId: string,
    role: WorkspaceRole | undefined,
    userId: string,
  ): Promise<Invite> {
    let link = await this.projectRepository.findLinkInvite(projectId);
    if (link) {
      // Expired link → mint a fresh one by rotating token + expiry in place.
      if (isInviteExpired(link)) {
        return this.projectRepository.refreshInvite(link.id, {
          token: this.generateToken(),
          expiresAt: addDays(new Date(), LINK_INVITE_TTL_DAYS),
          ...(role ? { role } : {}),
        });
      }
      if (role && link.role !== role) {
        link = await this.projectRepository.updateInviteRole(link.id, role);
      }
      return link;
    }

    try {
      return await this.projectRepository.createInvite({
        projectId,
        email: null,
        role: role ?? 'COMMENTER',
        token: this.generateToken(),
        isLink: true,
        invitedBy: userId,
        expiresAt: addDays(new Date(), LINK_INVITE_TTL_DAYS),
      });
    } catch (e) {
      // Lost the findFirst-then-create race: the partial unique index ("one pending link per project",
      // see migration add_partial_unique_indexes) rejected the duplicate → reuse the winner's link.
      if (isUniqueViolation(e)) {
        const existing = await this.projectRepository.findLinkInvite(projectId);
        if (existing) return existing;
      }
      throw e;
    }
  }

  async listPendingInvites(id: string, userId: string) {
    await this.getOwnedProjectOrThrow(id, userId);
    const data = await this.projectRepository.findPendingInvites(id);
    return { data };
  }

  private generateToken() {
    return randomBytes(18).toString('hex');
  }

  async updateMemberRole(
    id: string,
    memberUserId: string,
    body: UpdateProjectMemberRoleBodyType,
    userId: string,
  ) {
    await this.getOwnedProjectOrThrow(id, userId);
    const member = await this.projectRepository.findMember(id, memberUserId);
    if (!member) throw ProjectMemberNotFoundException;
    return this.projectRepository.updateMemberRole(member.id, body.role);
  }

  async removeMember(id: string, memberUserId: string, userId: string) {
    await this.getOwnedProjectOrThrow(id, userId);
    const member = await this.projectRepository.findMember(id, memberUserId);
    if (!member) throw ProjectMemberNotFoundException;
    await this.projectRepository.deleteMember(member.id);
    return { message: 'Member removed' };
  }
}
