import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { NotificationWithRefs } from 'src/notification/notification.repo';
import type { PinCommentWithAuthor, PinWithComments } from 'src/pin/pin.repo';
import { MS_PER_SECOND, REALTIME_TOKEN_TTL_SECONDS, resolveRealtimeConfig } from './realtime.config';
import {
  projectChannel,
  userChannel,
  type RealtimeEnvelope,
  type RealtimeEventType,
} from './realtime.events';

const MAX_EVENT_BYTES = 240_000;
const PUBLISH_TIMEOUT_MS = 5000;
const SERVER_TOKEN_REFRESH_MARGIN_SECONDS = 60;

interface ServerToken {
  value: string;
  expiresAtSeconds: number;
}

const serializeEvent = (type: RealtimeEventType, payload: object): string => {
  const event = JSON.stringify({ type, payload } satisfies RealtimeEnvelope);
  if (Buffer.byteLength(event) <= MAX_EVENT_BYTES || !('id' in payload)) return event;
  return JSON.stringify({ type, payload: { id: payload.id }, truncated: true } satisfies RealtimeEnvelope);
};

const hasRejectedEvents = (responseBody: string): boolean => {
  try {
    const { failed } = JSON.parse(responseBody) as { failed?: unknown[] };
    return Array.isArray(failed) && failed.length > 0;
  } catch {
    return false;
  }
};

@Injectable()
export class RealtimeGateway {
  private readonly logger = new Logger(RealtimeGateway.name);
  private serverToken: ServerToken | null = null;

  constructor(private readonly jwtService: JwtService) {}

  async emitPinCreated(projectId: string, pin: PinWithComments): Promise<void> {
    await this.publish(projectChannel(projectId), 'pin:created', pin);
  }

  async emitPinStatus(projectId: string, pin: PinWithComments): Promise<void> {
    await this.publish(projectChannel(projectId), 'pin:status', pin);
  }

  async emitPinDeleted(projectId: string, pinId: string): Promise<void> {
    await this.publish(projectChannel(projectId), 'pin:deleted', { pinId });
  }

  async emitCommentCreated(projectId: string, comment: PinCommentWithAuthor): Promise<void> {
    await this.publish(projectChannel(projectId), 'comment:created', comment);
  }

  async emitAgentSeen(projectId: string): Promise<void> {
    await this.publish(projectChannel(projectId), 'agent:seen', { at: new Date().toISOString() });
  }

  async emitPrototypeUpdated(projectId: string): Promise<void> {
    await this.publish(projectChannel(projectId), 'prototype:updated', { at: new Date().toISOString() });
  }

  async emitNotificationCreated(notifications: NotificationWithRefs[]): Promise<void> {
    await Promise.all(
      notifications.map((notification) =>
        this.publish(userChannel(notification.userId), 'notification:created', notification),
      ),
    );
  }

  private async publish(channel: string, type: RealtimeEventType, payload: object): Promise<void> {
    const config = resolveRealtimeConfig();
    if (!config) return;

    try {
      const response = await fetch(`https://${config.httpDomain}/event`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: this.getServerToken(config.tokenSecret),
        },
        body: JSON.stringify({ channel, events: [serializeEvent(type, payload)] }),
        signal: AbortSignal.timeout(PUBLISH_TIMEOUT_MS),
      });
      const responseBody = await response.text();
      if (!response.ok || hasRejectedEvents(responseBody)) {
        throw new Error(`AppSync answered ${response.status}: ${responseBody}`);
      }
    } catch (error) {
      this.logger.error(`Failed to publish ${type} to ${channel}`, error);
    }
  }

  private getServerToken(tokenSecret: string): string {
    const nowSeconds = Math.floor(Date.now() / MS_PER_SECOND);
    const cached = this.serverToken;
    if (cached && cached.expiresAtSeconds - SERVER_TOKEN_REFRESH_MARGIN_SECONDS > nowSeconds) {
      return cached.value;
    }

    const expiresAtSeconds = nowSeconds + REALTIME_TOKEN_TTL_SECONDS;
    const value = this.jwtService.sign(
      { role: 'server', iat: nowSeconds, exp: expiresAtSeconds },
      { secret: tokenSecret, algorithm: 'HS256' },
    );
    this.serverToken = { value, expiresAtSeconds };
    return value;
  }
}
