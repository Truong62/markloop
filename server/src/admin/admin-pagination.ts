type PageParams = { page: number; pageSize: number };

export const toSkipTake = ({ page, pageSize }: PageParams) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

export const toPage = <Item>(items: Item[], total: number, { page, pageSize }: PageParams) => ({
  items,
  total,
  page,
  pageSize,
});

export const buildCreatedAtRange = (from?: Date, to?: Date) =>
  from || to
    ? {
        createdAt: {
          ...(from ? { gte: from } : {}),
          ...(to ? { lte: to } : {}),
        },
      }
    : {};
