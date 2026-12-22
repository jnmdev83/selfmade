-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'COMPLETED', 'ARCHIVED');

-- AlterTable
ALTER TABLE "enrolments" ADD COLUMN     "batch_id" UUID;

-- AlterTable
ALTER TABLE "live_sessions" ADD COLUMN     "batch_id" UUID;

-- CreateTable
CREATE TABLE "course_batches" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "max_students" INTEGER,
    "schedule_note" TEXT,
    "status" "BatchStatus" NOT NULL DEFAULT 'UPCOMING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "course_batches_course_id_status_idx" ON "course_batches"("course_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "course_batches_course_id_code_key" ON "course_batches"("course_id", "code");

-- CreateIndex
CREATE INDEX "enrolments_batch_id_idx" ON "enrolments"("batch_id");

-- CreateIndex
CREATE INDEX "live_sessions_batch_id_idx" ON "live_sessions"("batch_id");

-- AddForeignKey
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "course_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_batches" ADD CONSTRAINT "course_batches_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "course_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
