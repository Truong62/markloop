import { Injectable } from '@nestjs/common';

@Injectable()
export class AiSweepScheduler {
  scheduleSweep(delayMs: number): Promise<void> {
    void delayMs;
    return Promise.resolve();
  }
}
