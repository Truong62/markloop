import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { Controller, Delete, Get, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ApiKeyService, type ApiKeyContext } from 'src/apikey/apikey.service';
import { PlanService } from 'src/billing/plan.service';
import { NotificationService } from 'src/notification/notification.service';
import { PinRepository } from 'src/pin/pin.repo';
import { PrismaService } from 'src/prisma/prisma.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { isPublish } from 'src/shared/decorators/auth.decorator';
import { VersionRepository } from 'src/version/version.repo';
import { McpScopeService } from './mcp-scope.service';
import { McpSourceService } from './mcp-source.service';
import { buildServer } from './mcp.server';
import { WatchSessionService } from './watch-session.service';

// An active auto-fix session calls many tools/minute (patching many pins), so the limit is raised above
// the default 30/60s while still blocking DoS. watch_feedback is a long-poll holding one connection ~50s → costs 1 request, no spam.
@Controller('mcp')
@isPublish()
@Throttle({ default: { limit: 240, ttl: 60_000 } })
export class McpController {
  constructor(
    private readonly apiKeyService: ApiKeyService,
    private readonly scope: McpScopeService,
    private readonly pinRepo: PinRepository,
    private readonly versionRepo: VersionRepository,
    private readonly source: McpSourceService,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly planService: PlanService,
    private readonly notificationService: NotificationService,
    private readonly watchSessions: WatchSessionService,
  ) {}

  @Post()
  post(@Req() req: Request, @Res() res: Response) {
    return this.handle(req, res, req.body);
  }

  @Get()
  get(@Req() req: Request, @Res() res: Response) {
    return this.handle(req, res, undefined);
  }

  @Delete()
  del(@Req() req: Request, @Res() res: Response) {
    return this.handle(req, res, undefined);
  }

  private async handle(req: Request, res: Response, body: unknown) {
    // Accept the key only via header. Do NOT accept ?key= (query strings leak into access logs / Referer / history → key exposure).
    const authz = (req.headers['authorization'] as string) || '';
    const bearer = /^Bearer\s+/i.test(authz) ? authz.replace(/^Bearer\s+/i, '') : '';
    const raw = (req.headers['x-api-key'] as string) || bearer || '';
    let ctx: ApiKeyContext;
    try {
      ctx = await this.apiKeyService.verify(raw);
    } catch {
      res.status(401).json({
        error:
          'unauthorized — MCP key required. Send header "Authorization: Bearer <KEY>" or "x-api-key: <KEY>". Create a key in the dashboard.',
      });
      return;
    }

    // Signal the long-poll (watch_feedback) when the client closes the connection so the loop exits early and stops polling the DB.
    const abort = new AbortController();
    const server = buildServer({
      ctx,
      scope: this.scope,
      pinRepo: this.pinRepo,
      versionRepo: this.versionRepo,
      source: this.source,
      prisma: this.prisma,
      realtime: this.realtime,
      planService: this.planService,
      recordUsage: (bytes) => this.apiKeyService.recordUsage(ctx.keyId, bytes),
      notificationService: this.notificationService,
      watchSessions: this.watchSessions,
      abortSignal: abort.signal,
    });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      abort.abort();
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  }
}
