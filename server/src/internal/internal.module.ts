import { Module } from '@nestjs/common';
import { PinModule } from 'src/pin/pin.module';
import { InternalEventsController } from './internal-events.controller';
import { InternalEventsService } from './internal-events.service';

@Module({
  imports: [PinModule],
  controllers: [InternalEventsController],
  providers: [InternalEventsService],
})
export class InternalModule {}
