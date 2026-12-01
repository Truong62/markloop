-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "cssLang" TEXT,
ADD COLUMN     "cssUrl" TEXT,
ADD COLUMN     "scssUrl" TEXT;

-- AlterTable
ALTER TABLE "versions" ADD COLUMN     "cssLang" TEXT,
ADD COLUMN     "cssUrl" TEXT,
ADD COLUMN     "scssUrl" TEXT;
