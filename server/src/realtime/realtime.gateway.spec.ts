/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return */
// uuid v14 is ESM-only and jest resolves its ESM entry; a factory mock avoids loading it
// (the real TokenService is never invoked here — we pass a mock).
jest.mock('uuid', () => ({ v4: () => 'test-uuid' }));

import { RealtimeGateway } from './realtime.gateway';

const makeSocket = (token?: string) =>
  ({
    id: `sock-${Math.random()}`,
    handshake: { auth: { token } },
    data: {},
    join: jest.fn().mockResolvedValue(undefined),
    to: jest.fn().mockReturnValue({ emit: jest.fn() }),
  }) as any;

describe('RealtimeGateway admin presence', () => {
  let gateway: RealtimeGateway;
  const tokenService = { validateAccessToken: jest.fn() };
  const sharedUserRepository = { findUnique: jest.fn() };
  const accessService = {};

  beforeEach(() => {
    jest.useFakeTimers();
    gateway = new RealtimeGateway(tokenService as any, sharedUserRepository as any, accessService as any);
    (gateway as any).server = { to: jest.fn().mockReturnValue({ emit: jest.fn() }) };
    tokenService.validateAccessToken.mockResolvedValue({ userId: 'u1', roleName: 'client' });
    sharedUserRepository.findUnique.mockResolvedValue({ id: 'u1', name: 'U', avatar: null });
  });
  afterEach(() => jest.useRealTimers());

  it('counts a user once across multiple sockets and joins admins to the admin room', async () => {
    const s1 = makeSocket('t');
    const s2 = makeSocket('t');
    await gateway.handleConnection(s1);
    await gateway.handleConnection(s2);
    expect(gateway.getOnlineUserIds()).toEqual(['u1']);

    gateway.handleDisconnect(s1);
    expect(gateway.getOnlineUserIds()).toEqual(['u1']);
    gateway.handleDisconnect(s2);
    expect(gateway.getOnlineUserIds()).toEqual([]);
  });

  it('joins admin sockets to the admin room, not guests/clients', async () => {
    tokenService.validateAccessToken.mockResolvedValue({ userId: 'a1', roleName: 'admin' });
    sharedUserRepository.findUnique.mockResolvedValue({ id: 'a1', name: 'A', avatar: null });
    const admin = makeSocket('t');
    await gateway.handleConnection(admin);
    expect(admin.join).toHaveBeenCalledWith('admin');

    tokenService.validateAccessToken.mockResolvedValue({ userId: 'u1', roleName: 'client' });
    sharedUserRepository.findUnique.mockResolvedValue({ id: 'u1', name: 'U', avatar: null });
    const client = makeSocket('t');
    await gateway.handleConnection(client);
    expect(client.join).not.toHaveBeenCalledWith('admin');
  });

  it('downgrades the socket to guest when joining a room fails', async () => {
    const socket = { ...makeSocket('t'), join: jest.fn().mockRejectedValue(new Error('join failed')) };

    await gateway.handleConnection(socket);

    expect(socket.data).toEqual({ userId: null, name: 'Guest', avatar: null });
    expect(gateway.getOnlineUserIds()).toEqual([]);
  });
});
