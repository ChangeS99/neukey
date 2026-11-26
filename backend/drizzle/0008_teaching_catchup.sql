-- Brings databases that applied an early draft of 0007 up to the final teaching schema. Safe to run on an up-to-date database.
ALTER TABLE "teaching_sessions" ADD COLUMN IF NOT EXISTS "level" text DEFAULT 'remember' NOT NULL;--> statement-breakpoint
ALTER TABLE "teaching_sessions" ADD COLUMN IF NOT EXISTS "ready" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "teaching_sessions" ADD COLUMN IF NOT EXISTS "context" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "teaching_sessions" ADD COLUMN IF NOT EXISTS "citations" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'teaching_messages' AND column_name = 'content') THEN
    ALTER TABLE "teaching_messages" RENAME COLUMN "content" TO "text";
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "teaching_messages" ADD COLUMN IF NOT EXISTS "input_tokens" integer;--> statement-breakpoint
ALTER TABLE "teaching_messages" ADD COLUMN IF NOT EXISTS "output_tokens" integer;
