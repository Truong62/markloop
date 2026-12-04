import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { Controller, Delete, Get, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { type ApiKeyContext, ApiKeyService } from 'src/apikey/apikey.service';
import { isPublish } from 'src/shared/decorators/auth.decorator';
import { McpServerFactory } from './mcp.server';

const MCP_THROTTLE_LIMIT = 240;
const MCP_THROTTLE_TTL_MS = 60_000;
const BEARER_PREFIX = /^Bearer\s+/i;
const UNAUTHORIZED_MESSAGE =
  'unauthorized — MCP key required. Send header "Authorization: Bearer <KEY>" or "x-api-key: <KEY>". Create a key in the dashboard.';

const extractApiKey = (request: Request): string => {
  const authorization = (request.headers['authorization'] as string) || '';
  const bearerKey = BEARER_PREFIX.test(authorization) ? authorization.replace(BEARER_PREFIX, '') : '';
  return (request.headers['x-api-key'] as string) || bearerKey || '';
};

@Controller('mcp')
@isPublish()
@Throttle({ default: { limit: MCP_THROTTLE_LIMIT, ttl: MCP_THROTTLE_TTL_MS } })
export class McpController {
  constructor(
    private readonly apiKeyService: ApiKeyService,
    private readonly serverFactory: McpServerFactory,
  ) {}

  @Post()
  post(@Req() request: Request, @Res() response: Response) {
    return this.handleMcpRequest(request, response, request.body);
  }

  @Get()
  get(@Req() request: Request, @Res() response: Response) {
    return this.handleMcpRequest(request, response, undefined);
  }

  @Delete()
  deleteSession(@Req() request: Request, @Res() response: Response) {
    return this.handleMcpRequest(request, response, undefined);
  }

  private async handleMcpRequest(request: Request, response: Response, body: unknown) {
    let ctx: ApiKeyContext;
    try {
      ctx = await this.apiKeyService.verify(extractApiKey(request));
    } catch {
      response.status(HttpStatus.UNAUTHORIZED).json({ error: UNAUTHORIZED_MESSAGE });
      return;
    }

    const abortController = new AbortController();
    const server = this.serverFactory.create(ctx, abortController.signal);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    response.on('close', () => {
      abortController.abort();
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(request, response, body);
  }
}
