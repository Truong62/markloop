import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { MessageResDTO } from 'src/auth/auth.dto';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import {
  ApiKeyCreatedResDTO,
  ApiKeyListResDTO,
  CreateApiKeyBodyDTO,
  GatewayEnsureResDTO,
  GatewayResDTO,
} from './apikey.dto';
import { ApiKeyService } from './apikey.service';

@Controller('api-keys')
export class ApiKeyController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  @Get()
  @ZodSerializerDto(ApiKeyListResDTO)
  list(@ActiveUser('userId') userId: string) {
    return this.apiKeyService.list(userId);
  }

  // User's MCP gateway key (1 per user). Must precede any dynamic route so 'gateway' isn't captured.
  @Get('gateway')
  @ZodSerializerDto(GatewayResDTO)
  getGateway(@ActiveUser('userId') userId: string) {
    return this.apiKeyService.getGateway(userId);
  }

  @Post('gateway')
  @ZodSerializerDto(GatewayEnsureResDTO)
  ensureGateway(@ActiveUser('userId') userId: string) {
    return this.apiKeyService.ensureGateway(userId);
  }

  @Post('gateway/rotate')
  @ZodSerializerDto(GatewayEnsureResDTO)
  rotateGateway(@ActiveUser('userId') userId: string) {
    return this.apiKeyService.rotateGateway(userId);
  }

  @Post()
  @ZodSerializerDto(ApiKeyCreatedResDTO)
  create(@Body() body: CreateApiKeyBodyDTO, @ActiveUser('userId') userId: string) {
    return this.apiKeyService.create(body, userId);
  }

  @Delete(':id')
  @ZodSerializerDto(MessageResDTO)
  revoke(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.apiKeyService.revoke(id, userId);
  }
}
