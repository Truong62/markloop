/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument */
jest.mock('uuid', () => ({ v4: () => 'test-uuid' }));

import { AI_QUEUED_SWEEP_DELAY_MS, AiStatus, PinStatus } from 'src/shared/constants/pin.constants';
import { AccessService, EffectiveRole } from 'src/shared/service/access.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import {
  PinAgentTagForbiddenException,
  PinAiStatusForbiddenException,
  PinForbiddenException,
  PinInvalidReferenceException,
  PinInvalidTransitionException,
  PinNotFoundException,
  PinProjectNotFoundException,
} from './pin.error';
import type { MentionType } from './pin.model';
import { PinRepository } from './pin.repo';
import { PinService } from './pin.service';

const PROJECT_ID = 'p1';
const PIN_ID = 'pin-1';
const COMMENT_ID = 'comment-1';
const AUTHOR_ID = 'author-1';
const OWNER_ID = 'owner-1';
const EDITOR_ID = 'editor-1';
const COMMENTER_ID = 'commenter-1';
const MEMBER_ID = 'member-1';
const AGENT_KEY_ID = 'agent-key-1';
const ANONYMOUS_NAME = 'Ẩn danh';
const SHORT_TEXT = 'Fix the header';
const LONG_TEXT = 'x'.repeat(90);
const ANCHOR = { selector: 'h1', x: 1, y: 2, w: 3, h: 4, px: 5, py: 6 };

const ALLOWED_TRANSITIONS: Record<PinStatus, PinStatus[]> = {
  OPEN: [PinStatus.IN_PROGRESS, PinStatus.APPLIED, PinStatus.VERIFIED],
  IN_PROGRESS: [PinStatus.APPLIED, PinStatus.VERIFIED],
  APPLIED: [PinStatus.VERIFIED, PinStatus.REOPENED],
  VERIFIED: [PinStatus.REOPENED],
  REOPENED: [PinStatus.IN_PROGRESS, PinStatus.APPLIED, PinStatus.VERIFIED],
};

const QUEUE_FOR_AGENT = {
  autoFix: true,
  aiStatus: AiStatus.QUEUED,
  aiStatusAt: expect.any(Date),
  aiAttempts: 0,
  aiRequestedById: EDITOR_ID,
};
const REQUEUE_AFTER_REPLY = {
  aiStatus: AiStatus.QUEUED,
  aiStatusNote: null,
  aiStatusAt: expect.any(Date),
  aiAttempts: 0,
};
const REOPEN = { status: PinStatus.REOPENED };

const mention = (type: MentionType['type'], id: string): MentionType => ({
  type,
  id,
  label: id,
  start: 0,
  length: 1,
});
const AGENT_MENTION = mention('agent', AGENT_KEY_ID);
const MEMBER_MENTION = mention('user', MEMBER_ID);

const makePin = (overrides: Record<string, unknown> = {}) => ({
  id: PIN_ID,
  projectId: PROJECT_ID,
  versionId: null,
  authorId: AUTHOR_ID,
  authorName: null,
  text: SHORT_TEXT,
  status: PinStatus.OPEN,
  autoFix: null,
  url: null,
  anchor: null,
  tag: null,
  snapshotUrl: null,
  clarityScore: null,
  intentTags: null,
  imageUrl: null,
  mentions: null,
  aiStatus: null,
  aiStatusNote: null,
  aiStatusAt: null,
  aiAttempts: 0,
  aiRequestedById: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  author: null,
  comments: [],
  ...overrides,
});

const makeComment = (overrides: Record<string, unknown> = {}) => ({
  id: COMMENT_ID,
  createdAt: new Date(0),
  author: null,
  ...overrides,
});

describe('PinService', () => {
  let events: string[];
  let transactionPinData: Record<string, unknown>;
  let eventBeforeSweep: string | undefined;
  let transactionClient: any;
  let prisma: any;
  let accessService: any;
  let realtime: any;
  let notificationService: any;
  let apiKeyService: any;
  let planService: any;
  let activityService: any;
  let storageService: any;
  let aiSweepScheduler: any;
  let service: PinService;

  const record = (event: string) => () => {
    events.push(event);
  };
  const givenPin = (overrides: Record<string, unknown> = {}) =>
    prisma.pin.findUnique.mockResolvedValue(makePin(overrides));
  const givenAccess = (role: EffectiveRole, visibility: 'PUBLIC' | 'PRIVATE' = 'PUBLIC') =>
    accessService.resolve.mockResolvedValue({ projectId: PROJECT_ID, visibility, ownerId: OWNER_ID, role });
  const writtenPinUpdates = () => transactionClient.pin.update.mock.calls.map(([args]: any[]) => args.data);

  beforeEach(() => {
    events = [];
    transactionPinData = {};
    eventBeforeSweep = undefined;
    transactionClient = {
      pin: {
        update: jest.fn(({ where, data }) => {
          events.push('tx.pin.update');
          transactionPinData = { ...transactionPinData, ...data };
          return Promise.resolve(makePin({ id: where.id, ...transactionPinData }));
        }),
      },
      pinComment: {
        create: jest.fn(({ data }) => {
          events.push('tx.pinComment.create');
          return Promise.resolve(makeComment(data));
        }),
      },
    };
    prisma = {
      pin: {
        findUnique: jest.fn(),
        create: jest.fn(({ data }) => Promise.resolve(makePin(data))),
        update: jest.fn(({ where, data }) => Promise.resolve(makePin({ id: where.id, ...data }))),
        delete: jest.fn().mockResolvedValue({ id: PIN_ID }),
      },
      pinComment: { findUnique: jest.fn() },
      version: { findUnique: jest.fn() },
      $transaction: jest.fn(async (work) => {
        events.push('tx:begin');
        const result = await work(transactionClient);
        events.push('tx:commit');
        return result;
      }),
    };
    accessService = Object.assign(new AccessService({} as any), {
      resolve: jest.fn(),
      listMemberUserIds: jest.fn().mockResolvedValue(new Set([MEMBER_ID])),
    });
    realtime = {
      emitPinCreated: jest.fn(record('emit:pin-created')),
      emitPinStatus: jest.fn(record('emit:pin')),
      emitPinDeleted: jest.fn(),
      emitCommentCreated: jest.fn(record('emit:comment')),
    };
    notificationService = {
      dispatchPinCreated: jest.fn(record('notify:pin-created')),
      dispatchCommentCreated: jest.fn(record('notify:comment')),
      dispatchMentioned: jest.fn(record('notify:mentioned')),
    };
    apiKeyService = { agentIdSetForProject: jest.fn().mockResolvedValue(new Set([AGENT_KEY_ID])) };
    planService = { assertCanUseAiFix: jest.fn().mockResolvedValue(undefined) };
    activityService = { log: jest.fn(record('activity')) };
    storageService = { deleteByPublicUrl: jest.fn().mockResolvedValue(undefined) };
    aiSweepScheduler = {
      scheduleSweep: jest.fn(() => {
        eventBeforeSweep = events.at(-1);
        return Promise.resolve();
      }),
    };
    service = new PinService(
      new PinRepository(prisma),
      accessService,
      realtime,
      notificationService,
      apiKeyService,
      planService,
      activityService,
      storageService,
      aiSweepScheduler,
    );
  });

  describe('loading a pin', () => {
    const pinActions: [string, (pinService: PinService) => Promise<unknown>][] = [
      ['updateStatus', (pinService) => pinService.updateStatus(PIN_ID, PinStatus.IN_PROGRESS, EDITOR_ID)],
      ['setAiStatus', (pinService) => pinService.setAiStatus(PIN_ID, EDITOR_ID, { status: AiStatus.QUEUED })],
      ['updateText', (pinService) => pinService.updateText(PIN_ID, 'new text', EDITOR_ID)],
      ['setTags', (pinService) => pinService.setTags(PIN_ID, ['layout'], EDITOR_ID)],
      ['delete', (pinService) => pinService.delete(PIN_ID, EDITOR_ID)],
      ['addComment', (pinService) => pinService.addComment(PIN_ID, { text: 'reply' }, EDITOR_ID)],
    ];

    it.each(pinActions)('%s reports a missing pin before resolving the project', async (_name, act) => {
      prisma.pin.findUnique.mockResolvedValue(null);

      await expect(act(service)).rejects.toBe(PinNotFoundException);
      expect(accessService.resolve).not.toHaveBeenCalled();
    });

    it.each(pinActions)('%s reports a missing project', async (_name, act) => {
      givenPin();
      accessService.resolve.mockResolvedValue(null);

      await expect(act(service)).rejects.toBe(PinProjectNotFoundException);
    });

    it.each([pinActions[2], pinActions[3], pinActions[4]])(
      '%s is refused for an editor who is not the author',
      async (_name, act) => {
        givenPin();
        givenAccess(EffectiveRole.EDITOR);

        await expect(act(service)).rejects.toBe(PinForbiddenException);
        expect(prisma.pin.update).not.toHaveBeenCalled();
        expect(prisma.pin.delete).not.toHaveBeenCalled();
      },
    );

    it('addComment is refused on a private project without a role', async () => {
      givenPin();
      givenAccess(EffectiveRole.NONE, 'PRIVATE');

      await expect(service.addComment(PIN_ID, { text: 'reply' }, COMMENTER_ID)).rejects.toBe(
        PinForbiddenException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('updateStatus', () => {
    it('follows the pin lifecycle transition table', async () => {
      givenAccess(EffectiveRole.OWNER);

      for (const from of Object.values(PinStatus)) {
        for (const to of Object.values(PinStatus)) {
          givenPin({ status: from, authorId: OWNER_ID });
          const attempt = service.updateStatus(PIN_ID, to, OWNER_ID);

          if (ALLOWED_TRANSITIONS[from].includes(to)) {
            await expect(attempt).resolves.toMatchObject({ id: PIN_ID, status: to });
          } else {
            await expect(attempt).rejects.toBe(PinInvalidTransitionException);
          }
        }
      }
    });

    it('rejects an invalid transition before checking permission', async () => {
      givenPin({ status: PinStatus.OPEN });
      givenAccess(EffectiveRole.COMMENTER);

      await expect(service.updateStatus(PIN_ID, PinStatus.REOPENED, COMMENTER_ID)).rejects.toBe(
        PinInvalidTransitionException,
      );
    });

    it.each([
      [
        PinStatus.VERIFIED,
        PinStatus.OPEN,
        'the author without a role',
        EffectiveRole.NONE,
        AUTHOR_ID,
        AUTHOR_ID,
        true,
      ],
      [
        PinStatus.VERIFIED,
        PinStatus.OPEN,
        'the owner of another author',
        EffectiveRole.OWNER,
        AUTHOR_ID,
        OWNER_ID,
        false,
      ],
      [
        PinStatus.VERIFIED,
        PinStatus.OPEN,
        'the owner of an anonymous pin',
        EffectiveRole.OWNER,
        null,
        OWNER_ID,
        true,
      ],
      [
        PinStatus.VERIFIED,
        PinStatus.OPEN,
        'an editor of an anonymous pin',
        EffectiveRole.EDITOR,
        null,
        EDITOR_ID,
        false,
      ],
      [
        PinStatus.REOPENED,
        PinStatus.APPLIED,
        'the author without a role',
        EffectiveRole.NONE,
        AUTHOR_ID,
        AUTHOR_ID,
        true,
      ],
      [PinStatus.REOPENED, PinStatus.APPLIED, 'the owner', EffectiveRole.OWNER, AUTHOR_ID, OWNER_ID, true],
      [PinStatus.REOPENED, PinStatus.APPLIED, 'an editor', EffectiveRole.EDITOR, AUTHOR_ID, EDITOR_ID, false],
      [PinStatus.IN_PROGRESS, PinStatus.OPEN, 'an editor', EffectiveRole.EDITOR, AUTHOR_ID, EDITOR_ID, true],
      [
        PinStatus.IN_PROGRESS,
        PinStatus.OPEN,
        'the commenting author',
        EffectiveRole.COMMENTER,
        AUTHOR_ID,
        AUTHOR_ID,
        false,
      ],
      [PinStatus.APPLIED, PinStatus.OPEN, 'the owner', EffectiveRole.OWNER, AUTHOR_ID, OWNER_ID, true],
      [
        PinStatus.APPLIED,
        PinStatus.OPEN,
        'a commenter',
        EffectiveRole.COMMENTER,
        AUTHOR_ID,
        COMMENTER_ID,
        false,
      ],
    ])('%s from %s by %s', async (status, from, _actor, role, authorId, userId, isAllowed) => {
      givenPin({ status: from, authorId });
      givenAccess(role);
      const attempt = service.updateStatus(PIN_ID, status, userId);

      if (!isAllowed) {
        await expect(attempt).rejects.toBe(PinForbiddenException);
        expect(prisma.pin.update).not.toHaveBeenCalled();
        expect(realtime.emitPinStatus).not.toHaveBeenCalled();
        return;
      }
      const updated = await attempt;
      expect(prisma.pin.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: PIN_ID }, data: { status } }),
      );
      expect(realtime.emitPinStatus).toHaveBeenCalledWith(PROJECT_ID, updated);
    });
  });

  describe('setAiStatus', () => {
    it('checks permission before the manual status rule', async () => {
      givenPin();
      givenAccess(EffectiveRole.COMMENTER);
      await expect(service.setAiStatus(PIN_ID, COMMENTER_ID, { status: AiStatus.WORKING })).rejects.toBe(
        PinForbiddenException,
      );

      givenAccess(EffectiveRole.EDITOR);
      await expect(service.setAiStatus(PIN_ID, EDITOR_ID, { status: AiStatus.WORKING })).rejects.toBe(
        PinAiStatusForbiddenException,
      );
      expect(planService.assertCanUseAiFix).not.toHaveBeenCalled();
    });

    it('gates a manual re-queue on the plan and writes the AI status', async () => {
      givenPin();
      givenAccess(EffectiveRole.EDITOR);

      const updated = await service.setAiStatus(PIN_ID, EDITOR_ID, { status: AiStatus.QUEUED });

      expect(planService.assertCanUseAiFix).toHaveBeenCalledWith(PROJECT_ID);
      expect(prisma.pin.update.mock.calls[0][0].data).toEqual({
        aiStatus: AiStatus.QUEUED,
        aiStatusNote: null,
        aiStatusAt: expect.any(Date),
      });
      expect(aiSweepScheduler.scheduleSweep).toHaveBeenCalledWith(AI_QUEUED_SWEEP_DELAY_MS);
      expect(realtime.emitPinStatus).toHaveBeenCalledWith(PROJECT_ID, updated);
    });

    it('schedules no sweep when the reviewer gives up on the AI fix', async () => {
      givenPin();
      givenAccess(EffectiveRole.EDITOR);

      await service.setAiStatus(PIN_ID, EDITOR_ID, { status: AiStatus.FAILED });

      expect(aiSweepScheduler.scheduleSweep).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('creates a pin without an agent tag', async () => {
      givenAccess(EffectiveRole.COMMENTER);

      const pin = await service.create(PROJECT_ID, { text: SHORT_TEXT, anchor: ANCHOR }, AUTHOR_ID);

      expect(prisma.pin.create.mock.calls[0][0].data).toEqual({
        projectId: PROJECT_ID,
        text: SHORT_TEXT,
        anchor: ANCHOR,
        authorId: AUTHOR_ID,
        authorName: null,
        clarityScore: 44,
        imageUrl: null,
        autoFix: null,
      });
      expect(planService.assertCanUseAiFix).not.toHaveBeenCalled();
      expect(aiSweepScheduler.scheduleSweep).not.toHaveBeenCalled();
      expect(realtime.emitPinCreated).toHaveBeenCalledWith(PROJECT_ID, pin);
      expect(notificationService.dispatchPinCreated).toHaveBeenCalledWith(pin, AUTHOR_ID, []);
      expect(notificationService.dispatchMentioned).toHaveBeenCalledWith(pin, pin, [], AUTHOR_ID);
      expect(activityService.log).toHaveBeenCalledWith(AUTHOR_ID, 'pin.create', {
        targetType: 'pin',
        targetId: PIN_ID,
        metadata: { projectId: PROJECT_ID },
      });
      expect(events).toEqual(['emit:pin-created', 'notify:pin-created', 'notify:mentioned', 'activity']);
    });

    it('queues the pin for the agent when an editor tags one', async () => {
      givenAccess(EffectiveRole.EDITOR);
      const anchor = { ...ANCHOR, elementText: 'Buy now' };
      const mentions = [MEMBER_MENTION, mention('user', 'stranger-1'), AGENT_MENTION, AGENT_MENTION];

      const pin = await service.create(
        PROJECT_ID,
        { text: LONG_TEXT, anchor, autoFix: false, mentions },
        EDITOR_ID,
      );

      expect(prisma.pin.create.mock.calls[0][0].data).toEqual({
        projectId: PROJECT_ID,
        text: LONG_TEXT,
        anchor,
        authorId: EDITOR_ID,
        authorName: null,
        clarityScore: 100,
        imageUrl: null,
        autoFix: true,
        aiStatus: AiStatus.QUEUED,
        aiStatusAt: expect.any(Date),
        aiRequestedById: EDITOR_ID,
        mentions: [MEMBER_MENTION, AGENT_MENTION],
      });
      expect(planService.assertCanUseAiFix).toHaveBeenCalledWith(PROJECT_ID);
      expect(aiSweepScheduler.scheduleSweep).toHaveBeenCalledWith(AI_QUEUED_SWEEP_DELAY_MS);
      expect(notificationService.dispatchPinCreated).toHaveBeenCalledWith(pin, EDITOR_ID, [MEMBER_ID]);
      expect(notificationService.dispatchMentioned).toHaveBeenCalledWith(pin, pin, [MEMBER_ID], EDITOR_ID);
    });

    it('refuses an agent tag from someone who cannot edit', async () => {
      givenAccess(EffectiveRole.COMMENTER);

      await expect(
        service.create(
          PROJECT_ID,
          { text: SHORT_TEXT, anchor: ANCHOR, mentions: [AGENT_MENTION] },
          AUTHOR_ID,
        ),
      ).rejects.toBe(PinAgentTagForbiddenException);
      expect(prisma.pin.create).not.toHaveBeenCalled();
    });

    it('rejects a version from another project', async () => {
      givenAccess(EffectiveRole.COMMENTER);
      prisma.version.findUnique.mockResolvedValue({ projectId: 'other-project' });

      await expect(
        service.create(PROJECT_ID, { text: SHORT_TEXT, anchor: ANCHOR, versionId: 'v1' }, AUTHOR_ID),
      ).rejects.toBe(PinInvalidReferenceException);
      expect(prisma.pin.create).not.toHaveBeenCalled();
    });

    it('stores anonymous feedback under the anonymous display name', async () => {
      givenAccess(EffectiveRole.COMMENTER);
      givenPin();

      await service.create(PROJECT_ID, { text: SHORT_TEXT, anchor: ANCHOR, anonymous: true }, AUTHOR_ID);
      await service.addComment(PIN_ID, { text: 'reply', anonymous: true }, AUTHOR_ID);

      expect(prisma.pin.create.mock.calls[0][0].data).toMatchObject({
        authorId: null,
        authorName: ANONYMOUS_NAME,
      });
      expect(transactionClient.pinComment.create.mock.calls[0][0].data).toMatchObject({
        authorId: null,
        authorName: ANONYMOUS_NAME,
      });
    });
  });

  describe('addComment', () => {
    it.each([
      ['an agent tag on an open pin', { status: PinStatus.OPEN }, true, [QUEUE_FOR_AGENT]],
      [
        'an agent tag on a verified pin waiting for info',
        { status: PinStatus.VERIFIED, aiStatus: AiStatus.NEEDS_INFO },
        true,
        [QUEUE_FOR_AGENT, REOPEN],
      ],
      [
        'a reply on an open pin waiting for info',
        { status: PinStatus.OPEN, aiStatus: AiStatus.NEEDS_INFO },
        false,
        [REQUEUE_AFTER_REPLY],
      ],
      [
        'a reply on an applied pin waiting for info',
        { status: PinStatus.APPLIED, aiStatus: AiStatus.NEEDS_INFO },
        false,
        [REOPEN],
      ],
      ['a reply on a verified pin', { status: PinStatus.VERIFIED }, false, [REOPEN]],
      ['a reply on an open pin', { status: PinStatus.OPEN }, false, []],
    ])('%s', async (_case, pinState, isAgentTagged, expectedPinUpdates) => {
      givenPin(pinState);
      givenAccess(EffectiveRole.EDITOR);
      const mentions = isAgentTagged ? [AGENT_MENTION] : undefined;

      const comment = await service.addComment(PIN_ID, { text: 'reply', mentions }, EDITOR_ID);

      expect(comment).toMatchObject({ id: COMMENT_ID, text: 'reply' });
      expect(transactionClient.pinComment.create.mock.calls[0][0].data).toEqual({
        pinId: PIN_ID,
        text: 'reply',
        authorId: EDITOR_ID,
        authorName: null,
        imageUrl: null,
        kind: 'comment',
        versionLabel: null,
        mentions,
      });
      expect(writtenPinUpdates()).toEqual(expectedPinUpdates);
      expect(prisma.pin.update).not.toHaveBeenCalled();
      expect(events).toEqual([
        'tx:begin',
        'tx.pinComment.create',
        ...expectedPinUpdates.map(() => 'tx.pin.update'),
        'tx:commit',
        'emit:comment',
        ...(expectedPinUpdates.length ? ['emit:pin'] : []),
        'notify:comment',
        'notify:mentioned',
        'activity',
      ]);
      if (expectedPinUpdates.length) {
        expect(realtime.emitPinStatus).toHaveBeenCalledWith(
          PROJECT_ID,
          expect.objectContaining(expectedPinUpdates.at(-1)),
        );
      }
      const isQueuedForAgent = expectedPinUpdates.some(
        (update) => 'aiStatus' in update && update.aiStatus === AiStatus.QUEUED,
      );
      if (isQueuedForAgent) {
        expect(aiSweepScheduler.scheduleSweep).toHaveBeenCalledWith(AI_QUEUED_SWEEP_DELAY_MS);
        expect(eventBeforeSweep).toBe('tx:commit');
      } else {
        expect(aiSweepScheduler.scheduleSweep).not.toHaveBeenCalled();
      }
      expect(realtime.emitCommentCreated).toHaveBeenCalledWith(PROJECT_ID, comment);
      expect(notificationService.dispatchCommentCreated).toHaveBeenCalledWith(
        expect.objectContaining({ id: PIN_ID }),
        comment,
        EDITOR_ID,
        [],
      );
      expect(activityService.log).toHaveBeenCalledWith(EDITOR_ID, 'comment.create', {
        targetType: 'pin',
        targetId: PIN_ID,
        metadata: { projectId: PROJECT_ID, commentId: COMMENT_ID },
      });
    });

    it('rejects a parent comment from another pin before writing', async () => {
      givenPin();
      givenAccess(EffectiveRole.EDITOR);
      prisma.pinComment.findUnique.mockResolvedValue({ pinId: 'other-pin' });

      await expect(
        service.addComment(PIN_ID, { text: 'reply', parentCommentId: 'parent-1' }, EDITOR_ID),
      ).rejects.toBe(PinInvalidReferenceException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('removes only the feedback images uploaded by the author of each record', async () => {
      givenPin({
        imageUrl: `feedback/${AUTHOR_ID}/pin.png\nhtml/other-project.html`,
        comments: [
          makeComment({ authorId: MEMBER_ID, imageUrl: `feedback/${AUTHOR_ID}/not-mine.png` }),
          makeComment({ authorId: MEMBER_ID, imageUrl: `feedback/${MEMBER_ID}/reply.png` }),
        ],
      });
      givenAccess(EffectiveRole.OWNER);

      await service.delete(PIN_ID, OWNER_ID);

      expect(storageService.deleteByPublicUrl.mock.calls.map(([url]: string[]) => url)).toEqual([
        keyToPublicUrl(`feedback/${AUTHOR_ID}/pin.png`),
        keyToPublicUrl(`feedback/${MEMBER_ID}/reply.png`),
      ]);
    });
  });
});
