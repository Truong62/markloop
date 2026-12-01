import { createZodDto } from 'nestjs-zod';
import {
  AiPushVersionBodySchema,
  ApiKeyCreatedResSchema,
  ApiKeyListResSchema,
  CreateApiKeyBodySchema,
  GatewayEnsureResSchema,
  GatewayResSchema,
  ProjectAgentListResSchema,
} from './apikey.model';

export class CreateApiKeyBodyDTO extends createZodDto(CreateApiKeyBodySchema) {}
export class ApiKeyCreatedResDTO extends createZodDto(ApiKeyCreatedResSchema) {}
export class ApiKeyListResDTO extends createZodDto(ApiKeyListResSchema) {}
export class AiPushVersionBodyDTO extends createZodDto(AiPushVersionBodySchema) {}
export class GatewayResDTO extends createZodDto(GatewayResSchema) {}
export class GatewayEnsureResDTO extends createZodDto(GatewayEnsureResSchema) {}
export class ProjectAgentListResDTO extends createZodDto(ProjectAgentListResSchema) {}
