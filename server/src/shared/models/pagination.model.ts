import z from 'zod';

export const ListMetaSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  hasMore: z.boolean(),
});

export type ListMeta = z.infer<typeof ListMetaSchema>;

export const buildListMeta = (page: number, limit: number, total: number): ListMeta => ({
  page,
  limit,
  total,
  hasMore: page * limit < total,
});
