-- CreateEnum
CREATE TYPE "MentorshipMode" AS ENUM ('ONE_TO_ONE', 'GROUP');

-- CreateEnum
CREATE TYPE "MentorshipBookingStatus" AS ENUM ('BOOKED', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "mentorship_slots" (
    "id" UUID NOT NULL,
    "educator_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "mode" "MentorshipMode" NOT NULL DEFAULT 'ONE_TO_ONE',
    "starts_at" TIMESTAMP(3) NOT NULL,
    "duration_min" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "fee_inr" INTEGER NOT NULL DEFAULT 0,
    "meeting_url" TEXT NOT NULL,
    "notes" TEXT,
    "is_cancelled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mentorship_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mentorship_bookings" (
    "id" UUID NOT NULL,
    "slot_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "goal_note" TEXT NOT NULL,
    "learning_plan_text" TEXT,
    "status" "MentorshipBookingStatus" NOT NULL DEFAULT 'BOOKED',
    "booked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mentorship_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mentorship_slots_educator_id_starts_at_idx" ON "mentorship_slots"("educator_id", "starts_at");

-- CreateIndex
CREATE INDEX "mentorship_bookings_student_id_status_idx" ON "mentorship_bookings"("student_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "mentorship_bookings_slot_id_student_id_key" ON "mentorship_bookings"("slot_id", "student_id");

-- AddForeignKey
ALTER TABLE "mentorship_slots" ADD CONSTRAINT "mentorship_slots_educator_id_fkey" FOREIGN KEY ("educator_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentorship_bookings" ADD CONSTRAINT "mentorship_bookings_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "mentorship_slots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentorship_bookings" ADD CONSTRAINT "mentorship_bookings_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
