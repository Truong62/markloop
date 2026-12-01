import { createZodDto } from 'nestjs-zod';
import { AcceptInviteBodySchema, AcceptInviteResSchema } from './invite.model';

export class AcceptInviteBodyDTO extends createZodDto(AcceptInviteBodySchema) {}
export class AcceptInviteResDTO extends createZodDto(AcceptInviteResSchema) {}
