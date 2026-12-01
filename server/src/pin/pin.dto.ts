import { createZodDto } from 'nestjs-zod';
import {
  CreateCommentBodySchema,
  CreatePinBodySchema,
  PinCommentSchema,
  PinListResSchema,
  PinWithCommentsSchema,
  UpdatePinAiStatusBodySchema,
  UpdatePinStatusBodySchema,
  UpdatePinTagsBodySchema,
  UpdatePinTextBodySchema,
} from './pin.model';

export class CreatePinBodyDTO extends createZodDto(CreatePinBodySchema) {}
export class UpdatePinStatusBodyDTO extends createZodDto(UpdatePinStatusBodySchema) {}
export class UpdatePinAiStatusBodyDTO extends createZodDto(UpdatePinAiStatusBodySchema) {}
export class UpdatePinTextBodyDTO extends createZodDto(UpdatePinTextBodySchema) {}
export class UpdatePinTagsBodyDTO extends createZodDto(UpdatePinTagsBodySchema) {}
export class CreateCommentBodyDTO extends createZodDto(CreateCommentBodySchema) {}

export class PinResDTO extends createZodDto(PinWithCommentsSchema) {}
export class PinListResDTO extends createZodDto(PinListResSchema) {}
export class PinCommentResDTO extends createZodDto(PinCommentSchema) {}
