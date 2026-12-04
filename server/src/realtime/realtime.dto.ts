import { createZodDto } from 'nestjs-zod';
import z from 'zod';

const RealtimeTokenBodySchema = z.object({ projectId: z.string().optional() }).default({});

const RealtimeTokenResSchema = z.object({
  token: z.string(),
  httpDomain: z.string(),
  realtimeDomain: z.string(),
  expiresAt: z.string(),
});

export type RealtimeTokenResType = z.infer<typeof RealtimeTokenResSchema>;

export class RealtimeTokenBodyDTO extends createZodDto(RealtimeTokenBodySchema) {}
export class RealtimeTokenResDTO extends createZodDto(RealtimeTokenResSchema) {}
