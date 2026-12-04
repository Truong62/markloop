import { createZodDto } from 'nestjs-zod';
import { BuildPromptBodySchema } from './prompt.model';

export class BuildPromptBodyDTO extends createZodDto(BuildPromptBodySchema) {}
