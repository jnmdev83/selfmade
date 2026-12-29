-- AlterTable
ALTER TABLE "educator_profiles" ADD COLUMN IF NOT EXISTS "education" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
