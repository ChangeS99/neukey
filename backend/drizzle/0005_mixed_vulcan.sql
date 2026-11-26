ALTER TABLE "chat_messages" ADD COLUMN "context" text;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "citations" jsonb;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "web_search" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "attachment_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;