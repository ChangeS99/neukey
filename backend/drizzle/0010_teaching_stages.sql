CREATE TABLE "teaching_checkpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"summary" text NOT NULL,
	"misconceptions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"gaps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"verdicts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"covers_until" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "teaching_messages" ADD COLUMN "level" text DEFAULT 'remember' NOT NULL;--> statement-breakpoint
ALTER TABLE "teaching_records" ADD COLUMN "verified_level" text;--> statement-breakpoint
ALTER TABLE "teaching_records" ADD COLUMN "levels" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "teaching_checkpoints" ADD CONSTRAINT "teaching_checkpoints_session_id_teaching_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."teaching_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "teaching_checkpoints_session_stage_uidx" ON "teaching_checkpoints" USING btree ("session_id","stage");--> statement-breakpoint
ALTER TABLE "teaching_sessions" DROP COLUMN "ready";