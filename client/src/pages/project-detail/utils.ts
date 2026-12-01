export function displayName(
  entity: { author: { name: string } | null; authorName: string | null },
  fallback: string,
): string {
  return entity.author?.name ?? entity.authorName ?? fallback
}
