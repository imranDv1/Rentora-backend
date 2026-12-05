CREATE TABLE "rental_request" (
	"id" text PRIMARY KEY NOT NULL,
	"property_id" text NOT NULL,
	"property_title" text NOT NULL,
	"user_id" text,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"move_in_date" text NOT NULL,
	"lease_length" text NOT NULL,
	"monthly_rent" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rental_request" ADD CONSTRAINT "rental_request_property_id_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."property"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rental_request" ADD CONSTRAINT "rental_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rental_request_property_id_idx" ON "rental_request" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "rental_request_created_at_idx" ON "rental_request" USING btree ("created_at");