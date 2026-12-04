import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from 'src/shared/decorators/auth.decorator';
import { InternalEventBodyDTO } from './internal-events.dto';
import { InternalEventsService } from './internal-events.service';
import { INTERNAL_EVENTS_PATH } from './origin-verify.middleware';

@Controller()
export class InternalEventsController {
  constructor(private readonly internalEventsService: InternalEventsService) {}

  @Post(INTERNAL_EVENTS_PATH)
  @Public()
  @SkipThrottle()
  @HttpCode(HttpStatus.NO_CONTENT)
  runJob(@Body() body: InternalEventBodyDTO): Promise<void> {
    return this.internalEventsService.runJob(body.job, body.secret);
  }
}
