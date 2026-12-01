import { createZodDto } from 'nestjs-zod';
import {
  CreateVersionBodySchema,
  ReviewVersionBodySchema,
  VersionListResSchema,
  VersionSchema,
} from './version.model';

export class CreateVersionBodyDTO extends createZodDto(CreateVersionBodySchema) {}
export class ReviewVersionBodyDTO extends createZodDto(ReviewVersionBodySchema) {}
export class VersionResDTO extends createZodDto(VersionSchema) {}
export class VersionListResDTO extends createZodDto(VersionListResSchema) {}
