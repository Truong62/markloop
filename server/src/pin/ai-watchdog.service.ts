import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationService } from 'src/notification/notification.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { AiStatus } from 'src/shared/constants/pin.constants';
import { PinRepository } from './pin.repo';

// Tagging an agent sets aiStatus=QUEUED and waits for an agent to pick it up. If no agent watches
// the project, it hangs forever. Watchdog: past the threshold → FAILED + note + notify the tagger, so the widget escapes the "waiting" state.
@Injectable()
export class AiWatchdogService {
  private readonly logger = new Logger(AiWatchdogService.name);
  private static readonly QUEUED_STALE_MS = 15 * 60 * 1000;
  // Agent-driven states get a longer leash: a real fix can legitimately take a while, but an agent that
  // crashed/disconnected mid-fix would otherwise leave the pin "working…" forever.
  private static readonly WORKING_STALE_MS = 30 * 60 * 1000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pinRepository: PinRepository,
    private readonly realtime: RealtimeGateway,
    private readonly notificationService: NotificationService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireStalePins(): Promise<void> {
    // QUEUED: no agent picked the pin up. NEEDS_INFO is deliberately excluded — those pins are waiting on a
    // HUMAN reply (ask_clarification) and must wait indefinitely; a reply re-queues them (pin.service).
    await this.expireByStatus(
      [AiStatus.QUEUED],
      AiWatchdogService.QUEUED_STALE_MS,
      'Không có agent nào xử lý sau 15 phút.',
    );
    // WORKING/FINISHING: the agent claimed the pin but never reported back (crash/disconnect) — release it
    // so the widget escapes the "AI is working…" state and the reviewer can Try again.
    await this.expireByStatus(
      [AiStatus.WORKING, AiStatus.FINISHING],
      AiWatchdogService.WORKING_STALE_MS,
      'Agent không phản hồi sau 30 phút — bấm "Thử lại" để xử lý tiếp.',
    );
  }

  private async expireByStatus(statuses: AiStatus[], staleMs: number, note: string): Promise<void> {
    const cutoff = new Date(Date.now() - staleMs);
    const stale = await this.prisma.pin.findMany({
      where: { aiStatus: { in: statuses }, aiStatusAt: { lt: cutoff } },
      select: { id: true },
    });
    if (stale.length === 0) return;

    this.logger.log(`Expiring ${stale.length} stale ${statuses.join('/')} pin(s)`);
    for (const { id } of stale) {
      try {
        const updated = await this.pinRepository.setAiStatus(id, AiStatus.FAILED, note);
        this.realtime.emitPinStatus(updated.projectId, updated);
        this.notificationService.dispatchAiResult(updated, updated.aiRequestedById, false);
      } catch (error) {
        this.logger.warn(`Failed to expire stale pin ${id}: ${String(error)}`);
      }
    }
  }
}
