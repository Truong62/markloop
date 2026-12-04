import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationService } from 'src/notification/notification.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { AiStatus } from 'src/shared/constants/pin.constants';
import { PinRepository } from './pin.repo';

// Tagging an agent sets aiStatus=QUEUED and waits for an agent to pick it up. If no agent watches
// the project, it hangs forever. Watchdog: past the threshold → FAILED + note + notify the tagger, so the widget escapes the "waiting" state.
@Injectable()
export class AiWatchdogService {
  private readonly logger = new Logger(AiWatchdogService.name);
  private static readonly QUEUED_STALE_MS = 15 * 60 * 1000;
  private static readonly QUEUED_STALE_NOTE = 'Không có agent nào xử lý sau 15 phút.';
  private static readonly WORKING_STALE_MS = 30 * 60 * 1000;
  private static readonly WORKING_STALE_NOTE =
    'Agent không phản hồi sau 30 phút — bấm "Thử lại" để xử lý tiếp.';

  constructor(
    private readonly pinRepository: PinRepository,
    private readonly realtime: RealtimeGateway,
    private readonly notificationService: NotificationService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireStalePins(): Promise<void> {
    await this.expireByStatus(
      [AiStatus.QUEUED],
      AiWatchdogService.QUEUED_STALE_MS,
      AiWatchdogService.QUEUED_STALE_NOTE,
    );
    await this.expireByStatus(
      [AiStatus.WORKING, AiStatus.FINISHING],
      AiWatchdogService.WORKING_STALE_MS,
      AiWatchdogService.WORKING_STALE_NOTE,
    );
  }

  private async expireByStatus(statuses: AiStatus[], staleMs: number, note: string): Promise<void> {
    const staleBefore = new Date(Date.now() - staleMs);
    const stalePinIds = await this.pinRepository.findStaleAiPinIds(statuses, staleBefore);
    if (stalePinIds.length === 0) return;

    this.logger.log(`Expiring ${stalePinIds.length} stale ${statuses.join('/')} pin(s)`);
    for (const pinId of stalePinIds) {
      try {
        const updated = await this.pinRepository.setAiStatus(pinId, AiStatus.FAILED, note);
        this.realtime.emitPinStatus(updated.projectId, updated);
        this.notificationService.dispatchAiResult(updated, updated.aiRequestedById, false);
      } catch (error) {
        this.logger.warn(`Failed to expire stale pin ${pinId}: ${String(error)}`);
      }
    }
  }
}
