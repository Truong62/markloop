export { ProjectMemberRole, ProjectSourceType, ProjectVisibility } from 'generated/prisma/client';

export const CSS_LANGS = ['css', 'scss'] as const;
export const DEFAULT_CSS_LANG: (typeof CSS_LANGS)[number] = 'css';
