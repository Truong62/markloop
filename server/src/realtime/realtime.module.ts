import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { RealtimeTokenService } from './realtime-token.service';
import { RealtimeController } from './realtime.controller';
import { RealtimeGateway } from './realtime.gateway';

@Module({
  imports: [JwtModule],
  controllers: [RealtimeController],
  providers: [RealtimeGateway, RealtimeTokenService],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
