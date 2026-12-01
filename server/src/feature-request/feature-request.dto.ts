import { createZodDto } from 'nestjs-zod';
import {
  CreateCommentBodySchema,
  CreateFeatureRequestBodySchema,
  FeatureRequestCommentSchema,
  FeatureRequestDetailResSchema,
  FeatureRequestItemSchema,
  FeatureRequestListResSchema,
  VoteResSchema,
} from './feature-request.model';

export class CreateFeatureRequestBodyDTO extends createZodDto(CreateFeatureRequestBodySchema) {}
export class CreateCommentBodyDTO extends createZodDto(CreateCommentBodySchema) {}
export class FeatureRequestItemDTO extends createZodDto(FeatureRequestItemSchema) {}
export class FeatureRequestListResDTO extends createZodDto(FeatureRequestListResSchema) {}
export class FeatureRequestDetailResDTO extends createZodDto(FeatureRequestDetailResSchema) {}
export class FeatureRequestCommentDTO extends createZodDto(FeatureRequestCommentSchema) {}
export class VoteResDTO extends createZodDto(VoteResSchema) {}
