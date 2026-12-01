import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { DefaultEventsMap, Server, Socket } from 'socket.io';
import type { NotificationWithRefs } from 'src/notification/notification.repo';
import type { PinWithComments } from 'src/pin/pin.repo';
import envConfig from 'src/shared/config';
import { AuthType } from 'src/shared/constants/auth.constants';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Auth } from 'src/shared/decorators/auth.decorator';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { AccessService } from 'src/shared/service/access.service';
import { TokenService } from 'src/shared/service/token.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import {
  ADMIN_ROOM,
  ClientToServerEvents,
  PinCommentWithAuthor,
  PresenceUser,
  projectRoom,
  ServerToClientEvents,
  SocketData,
  userRoom,
} from './realtime.events';

type RealtimeServer = Server<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;
type RealtimeSocket = Socket<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;

@Auth([AuthType.None])
@WebSocketGateway({
  cors: {
    origin: [
      ...new Set([envConfig.FRONTEND_URL, envConfig.APP_ORIGIN, envConfig.ADMIN_ORIGIN].filter(Boolean)),
    ],
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() private readonly server!: RealtimeServer;

  private readonly joined = new Map<string, Set<string>>();

  // userId -> live socket count; a user is online while count > 0.
  private readonly onlineSockets = new Map<string, number>();
  private presenceTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly tokenService: TokenService,
    private readonly sharedUserRepository: SharedUserRepository,
    private readonly accessService: AccessService,
  ) {}

  private hasJoined(client: RealtimeSocket, projectId: string): boolean {
    return this.joined.get(client.id)?.has(projectId) ?? false;
  }

  async handleConnection(client: RealtimeSocket): Promise<void> {
    const auth = client.handshake.auth as { token?: string; authorName?: string };
    const guestName = auth.authorName?.trim() || 'Guest';
    try {
      if (auth.token) {
        // Full stateful validation (block / password-change / role-change), not just JWT verify — otherwise a
        // revoked token could open the socket and keep receiving live pin/comment/presence/notification events.
        const payload = await this.tokenService.validateAccessToken(auth.token);
        const user = await this.sharedUserRepository.findUnique({ id: payload.userId });
        if (user) {
          client.data.userId = user.id;
          client.data.name = user.name;
          client.data.avatar = keyToPublicUrl(user.avatar);
          await client.join(userRoom(user.id));
          if (payload.roleName === ROLE_NAME.ADMIN) await client.join(ADMIN_ROOM);
          this.onlineSockets.set(user.id, (this.onlineSockets.get(user.id) ?? 0) + 1);
          this.schedulePresenceBroadcast();
          return;
        }
      }
    } catch {
      // expired/invalid/revoked token - consider as guest
    }
    client.data.userId = null;
    client.data.name = guestName;
    client.data.avatar = null;
  }

  handleDisconnect(client: RealtimeSocket): void {
    const userId = client.data.userId;
    if (userId) {
      const count = (this.onlineSockets.get(userId) ?? 1) - 1;
      if (count <= 0) this.onlineSockets.delete(userId);
      else this.onlineSockets.set(userId, count);
      this.schedulePresenceBroadcast();
    }

    const rooms = this.joined.get(client.id);
    if (rooms) {
      for (const projectId of rooms) {
        client.to(projectRoom(projectId)).emit('presence:leave', { clientId: client.id });
      }
      this.joined.delete(client.id);
    }
  }

  @SubscribeMessage('project:join')
  async onJoin(
    @ConnectedSocket() client: RealtimeSocket,
    @MessageBody() body: { projectId: string; versionId?: string },
  ): Promise<{ users: PresenceUser[] }> {
    const access = await this.accessService.resolve(body.projectId, client.data.userId ?? undefined);
    if (!access || !this.accessService.canView(access)) return { users: [] };

    const room = projectRoom(body.projectId);
    await client.join(room);
    let rooms = this.joined.get(client.id);
    if (!rooms) {
      rooms = new Set();
      this.joined.set(client.id, rooms);
    }
    rooms.add(body.projectId);

    client.to(room).emit('presence:join', this.toPresence(client));
    return { users: await this.presenceList(body.projectId) };
  }

  @SubscribeMessage('project:leave')
  async onLeave(
    @ConnectedSocket() client: RealtimeSocket,
    @MessageBody() body: { projectId: string },
  ): Promise<void> {
    const room = projectRoom(body.projectId);
    await client.leave(room);
    this.joined.get(client.id)?.delete(body.projectId);
    client.to(room).emit('presence:leave', { clientId: client.id });
  }

  @SubscribeMessage('cursor:move')
  onCursorMove(
    @ConnectedSocket() client: RealtimeSocket,
    @MessageBody() body: { projectId: string; x: number; y: number; sx: number; sy: number },
  ): void {
    if (!this.hasJoined(client, body.projectId)) return;
    client.to(projectRoom(body.projectId)).emit('cursor:update', {
      clientId: client.id,
      x: body.x,
      y: body.y,
      sx: body.sx,
      sy: body.sy,
    });
  }

  @SubscribeMessage('comment:typing')
  onTyping(
    @ConnectedSocket() client: RealtimeSocket,
    @MessageBody() body: { projectId: string; pinId: string; typing: boolean },
  ): void {
    if (!this.hasJoined(client, body.projectId)) return;
    client
      .to(projectRoom(body.projectId))
      .emit('comment:typing', { clientId: client.id, pinId: body.pinId, typing: body.typing });
  }

  emitPinCreated(projectId: string, pin: PinWithComments): void {
    this.server.to(projectRoom(projectId)).emit('pin:created', pin);
  }

  emitPinStatus(projectId: string, pin: PinWithComments): void {
    this.server.to(projectRoom(projectId)).emit('pin:status', pin);
  }

  emitPinDeleted(projectId: string, pinId: string): void {
    this.server.to(projectRoom(projectId)).emit('pin:deleted', { pinId });
  }

  emitCommentCreated(projectId: string, comment: PinCommentWithAuthor): void {
    this.server.to(projectRoom(projectId)).emit('comment:created', comment);
  }

  emitAgentSeen(projectId: string): void {
    this.server.to(projectRoom(projectId)).emit('agent:seen', { at: new Date().toISOString() });
  }

  emitPrototypeUpdated(projectId: string): void {
    this.server.to(projectRoom(projectId)).emit('prototype:updated', { at: new Date().toISOString() });
  }

  emitNotificationCreated(notifications: NotificationWithRefs[]): void {
    for (const notification of notifications) {
      this.server.to(userRoom(notification.userId)).emit('notification:created', notification);
    }
  }

  // A user is considered online if at least one socket has joined their personal room (joined on connect when a token is present).
  async isUserOnline(userId: string): Promise<boolean> {
    const sockets = await this.server.in(userRoom(userId)).fetchSockets();
    return sockets.length > 0;
  }

  getOnlineUserIds(): string[] {
    return [...this.onlineSockets.keys()];
  }

  // Debounce 2s: connect/disconnect bursts (page loads) collapse into one presence frame.
  private schedulePresenceBroadcast(): void {
    if (this.presenceTimer) return;
    this.presenceTimer = setTimeout(() => {
      this.presenceTimer = null;
      this.server.to(ADMIN_ROOM).emit('admin:presence', { online: this.onlineSockets.size });
    }, 2000);
  }

  private toPresence(client: RealtimeSocket): PresenceUser {
    return {
      clientId: client.id,
      userId: client.data.userId,
      name: client.data.name,
      avatar: client.data.avatar,
    };
  }

  private async presenceList(projectId: string): Promise<PresenceUser[]> {
    const sockets = await this.server.in(projectRoom(projectId)).fetchSockets();
    return sockets.map((s) => ({
      clientId: s.id,
      userId: s.data.userId,
      name: s.data.name,
      avatar: s.data.avatar,
    }));
  }
}
