CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`tractate` text DEFAULT '' NOT NULL,
	`ref` text DEFAULT '' NOT NULL,
	`part` text DEFAULT 'other' NOT NULL,
	`quote` text DEFAULT '' NOT NULL,
	`target_json` text DEFAULT '{}' NOT NULL,
	`context_json` text DEFAULT '{}' NOT NULL,
	`text` text NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`admin_mail` text DEFAULT 'pending' NOT NULL,
	`user_mail` text DEFAULT 'pending' NOT NULL,
	`next_at` integer DEFAULT 0 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`lease` text,
	`error` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `feedback_user_created` ON `feedback` (`user_id`,`created_at`);
