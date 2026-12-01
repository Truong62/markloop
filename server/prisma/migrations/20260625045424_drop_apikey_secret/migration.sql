/*
  Warnings:

  - You are about to drop the column `secret` on the `api_keys` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "api_keys" DROP COLUMN "secret";
