CREATE TYPE "public"."teaching_role" AS ENUM('user', 'assistant');--> statement-breakpoint
CREATE TYPE "public"."teaching_status" AS ENUM('active', 'finished');--> statement-breakpoint
CREATE TABLE "teaching_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"role" "teaching_role" NOT NULL,
	"text" text NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kp_id" uuid NOT NULL,
	"session_id" uuid,
	"summary" text NOT NULL,
	"bloom_level" text NOT NULL,
	"misconceptions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"gaps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kp_id" uuid NOT NULL,
	"status" "teaching_status" DEFAULT 'active' NOT NULL,
	"level" text DEFAULT 'remember' NOT NULL,
	"ready" boolean DEFAULT false NOT NULL,
	"context" text DEFAULT '' NOT NULL,
	"citations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "teaching_messages" ADD CONSTRAINT "teaching_messages_session_id_teaching_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."teaching_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_records" ADD CONSTRAINT "teaching_records_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_records" ADD CONSTRAINT "teaching_records_kp_id_key_points_id_fk" FOREIGN KEY ("kp_id") REFERENCES "public"."key_points"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_records" ADD CONSTRAINT "teaching_records_session_id_teaching_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."teaching_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_sessions" ADD CONSTRAINT "teaching_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_sessions" ADD CONSTRAINT "teaching_sessions_kp_id_key_points_id_fk" FOREIGN KEY ("kp_id") REFERENCES "public"."key_points"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "teaching_messages_session_idx" ON "teaching_messages" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE INDEX "teaching_records_kp_idx" ON "teaching_records" USING btree ("kp_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "teaching_sessions_active_uidx" ON "teaching_sessions" USING btree ("user_id","kp_id") WHERE "teaching_sessions"."status" = 'active';