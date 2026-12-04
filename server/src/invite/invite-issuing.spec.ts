/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument */
import { addDays } from 'date-fns';
import { ProjectMemberAlreadyExistsException } from 'src/project/project.error';
import { ProjectService } from 'src/project/project.service';
import envConfig from 'src/shared/config';
import { EmailInvitePendingException } from 'src/workspace/workspace.error';
import { WorkspaceService } from 'src/workspace/workspace.service';
import { InviteService } from './invite.service';

type ScopeKey = 'projectId' | 'workspaceId';

const NOW = new Date('2026-03-10T08:00:00.000Z');
const SCOPE_ID = 'scope-1';
const OWNER_ID = 'owner-1';
const INVITEE_EMAIL = 'invitee@example.com';
const TOKEN_PATTERN = /^[0-9a-f]{36}$/;
const UNIQUE_VIOLATION = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });

const makeInvite = (scopeKey: ScopeKey, overrides: Record<string, unknown>) => ({
  id: 'inv-existing',
  [scopeKey]: SCOPE_ID,
  email: null,
  role: 'COMMENTER',
  status: 'pending',
  token: 'existing-token',
  isLink: false,
  invitedBy: OWNER_ID,
  expiresAt: addDays(NOW, 1),
  ...overrides,
});

const makeStore = (scopeKey: ScopeKey, invites: any[]) => {
  const members: any[] = [];
  const pending = (isLink: boolean) =>
    invites.filter((i) => i[scopeKey] === SCOPE_ID && i.isLink === isLink && i.status === 'pending');
  const patch = (id: string, data: Record<string, unknown>) =>
    Promise.resolve(
      Object.assign(
        invites.find((i) => i.id === id),
        data,
      ),
    );
  const scopeRepo = {
    findById: () => Promise.resolve({ id: SCOPE_ID, ownerId: OWNER_ID, members: [] }),
    findMember: () => Promise.resolve(null),
    createMember: jest.fn((data: Record<string, unknown>) => {
      const member = { id: 'member-1', ...data };
      members.push(member);
      return Promise.resolve(member);
    }),
  };
  const inviteRepo = {
    findPendingEmailInvite: (_scope: unknown, email: string) =>
      Promise.resolve(pending(false).find((i) => i.email === email) ?? null),
    findPendingLink: () => Promise.resolve(pending(true)[0] ?? null),
    create: jest.fn((data: Record<string, unknown>) => {
      const invite = { id: `inv-${invites.length + 1}`, status: 'pending', ...data };
      invites.push(invite);
      return Promise.resolve(invite);
    }),
    refresh: patch,
    updateRole: (id: string, role: string) => patch(id, { role }),
  };
  return { invites, members, scopeRepo, inviteRepo, inviteService: new InviteService(inviteRepo as any) };
};

type Store = ReturnType<typeof makeStore>;

const buildProjectService = (store: Store, existingUser: unknown) => {
  const service = new ProjectService(
    store.scopeRepo as any,
    {} as any,
    { findUnique: () => Promise.resolve(existingUser) } as any,
    { resolve: () => Promise.resolve({ role: 'OWNER' }), isOwner: () => true } as any,
    {} as any,
    { log: jest.fn() } as any,
    store.inviteService,
  );
  return {
    inviteMember: (role: string) =>
      service.inviteMember(SCOPE_ID, { email: INVITEE_EMAIL, role } as any, OWNER_ID),
    getLink: (role?: string) => service.getOrCreateProjectLink(SCOPE_ID, { role } as any, OWNER_ID),
  };
};

const buildWorkspaceService = (store: Store, existingUser: unknown) => {
  const service = new WorkspaceService(
    store.scopeRepo as any,
    { findUnique: () => Promise.resolve(existingUser) } as any,
    store.inviteService,
    { log: jest.fn() } as any,
  );
  return {
    inviteMember: (role: string) =>
      service.inviteMember(SCOPE_ID, { email: INVITEE_EMAIL, role } as any, OWNER_ID),
    getLink: (role?: string) => service.getOrCreateWorkspaceLink(SCOPE_ID, { role } as any, OWNER_ID),
  };
};

describe.each([
  {
    name: 'ProjectService',
    scopeKey: 'projectId' as ScopeKey,
    pendingError: ProjectMemberAlreadyExistsException,
    build: buildProjectService,
  },
  {
    name: 'WorkspaceService',
    scopeKey: 'workspaceId' as ScopeKey,
    pendingError: EmailInvitePendingException,
    build: buildWorkspaceService,
  },
])('$name invite issuing', ({ scopeKey, pendingError, build }) => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(NOW));
  afterEach(() => jest.useRealTimers());

  it('adds an existing user as a member without creating an invite', async () => {
    const store = makeStore(scopeKey, []);
    const result = await build(store, { id: 'user-2' }).inviteMember('EDITOR');

    expect(result).toEqual({
      member: { id: 'member-1', [scopeKey]: SCOPE_ID, userId: 'user-2', role: 'EDITOR' },
      invite: null,
    });
    expect(store.invites).toEqual([]);
  });

  it('creates a 7-day email invite for an unknown email', async () => {
    const store = makeStore(scopeKey, []);
    const result = await build(store, null).inviteMember('EDITOR');

    expect(result).toEqual({ member: null, invite: store.invites[0] });
    expect(store.inviteRepo.create).toHaveBeenCalledWith({
      [scopeKey]: SCOPE_ID,
      email: INVITEE_EMAIL,
      role: 'EDITOR',
      token: expect.stringMatching(TOKEN_PATTERN),
      isLink: false,
      invitedBy: OWNER_ID,
      expiresAt: addDays(NOW, 7),
    });
  });

  it('rejects a still-valid pending email invite with the module error', async () => {
    const store = makeStore(scopeKey, [makeInvite(scopeKey, { email: INVITEE_EMAIL })]);

    await expect(build(store, null).inviteMember('EDITOR')).rejects.toBe(pendingError);
    expect(store.invites[0].token).toBe('existing-token');
    expect(store.inviteRepo.create).not.toHaveBeenCalled();
  });

  it('rotates an expired pending email invite in place', async () => {
    const expired = makeInvite(scopeKey, { email: INVITEE_EMAIL, expiresAt: addDays(NOW, -1) });
    const store = makeStore(scopeKey, [expired]);
    const result = await build(store, null).inviteMember('EDITOR');

    expect(result).toEqual({ member: null, invite: store.invites[0] });
    expect(store.invites).toHaveLength(1);
    expect(store.invites[0]).toMatchObject({
      id: 'inv-existing',
      role: 'EDITOR',
      token: expect.stringMatching(TOKEN_PATTERN),
      expiresAt: addDays(NOW, 7),
    });
  });

  it('creates a 30-day COMMENTER link when none exists', async () => {
    const store = makeStore(scopeKey, []);
    const result = await build(store, null).getLink();

    const { token } = store.invites[0];
    expect(result).toEqual({ token, url: `${envConfig.FRONTEND_URL}/invite/${token}`, role: 'COMMENTER' });
    expect(store.inviteRepo.create).toHaveBeenCalledWith({
      [scopeKey]: SCOPE_ID,
      email: null,
      role: 'COMMENTER',
      token: expect.stringMatching(TOKEN_PATTERN),
      isLink: true,
      invitedBy: OWNER_ID,
      expiresAt: addDays(NOW, 30),
    });
  });

  it('reuses an active link and only updates its role when a different one is asked', async () => {
    const store = makeStore(scopeKey, [makeInvite(scopeKey, { isLink: true })]);
    const service = build(store, null);

    expect(await service.getLink()).toEqual({
      token: 'existing-token',
      url: `${envConfig.FRONTEND_URL}/invite/existing-token`,
      role: 'COMMENTER',
    });
    expect(await service.getLink('EDITOR')).toMatchObject({ token: 'existing-token', role: 'EDITOR' });
    expect(store.invites).toHaveLength(1);
    expect(store.invites[0].expiresAt).toEqual(addDays(NOW, 1));
  });

  it('rotates an expired link in place, keeping its role unless a new one is asked', async () => {
    const store = makeStore(scopeKey, [makeInvite(scopeKey, { isLink: true, expiresAt: addDays(NOW, -1) })]);
    const kept = await build(store, null).getLink();

    expect(kept.token).toMatch(TOKEN_PATTERN);
    expect(kept.role).toBe('COMMENTER');
    expect(store.invites).toHaveLength(1);
    expect(store.invites[0]).toMatchObject({
      id: 'inv-existing',
      token: kept.token,
      expiresAt: addDays(NOW, 30),
    });

    store.invites[0].expiresAt = addDays(NOW, -1);
    const changed = await build(store, null).getLink('EDITOR');
    expect(changed.role).toBe('EDITOR');
    expect(changed.token).not.toBe(kept.token);
  });

  it('reuses the winning link when link creation loses the unique-index race', async () => {
    const store = makeStore(scopeKey, []);
    store.inviteRepo.create.mockImplementationOnce(() => {
      store.invites.push(makeInvite(scopeKey, { isLink: true, token: 'winner-token' }));
      return Promise.reject(UNIQUE_VIOLATION);
    });

    expect(await build(store, null).getLink()).toMatchObject({ token: 'winner-token', role: 'COMMENTER' });
    expect(store.invites).toHaveLength(1);
  });
});
