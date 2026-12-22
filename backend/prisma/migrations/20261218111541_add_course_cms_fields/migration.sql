-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "certificate_text" TEXT,
ADD COLUMN     "chart_compliance_text" TEXT,
ADD COLUMN     "eligibility_text" TEXT,
ADD COLUMN     "rubric_criteria_json" JSONB;
