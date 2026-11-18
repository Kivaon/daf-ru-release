CREATE TABLE `lexicon_entries` (
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`payload_json` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`provider` text DEFAULT 'РОБОТ' NOT NULL,
	`author_user_id` text DEFAULT 'robot' NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`kind`, `id`)
);
--> statement-breakpoint
CREATE INDEX `lexicon_entries_status` ON `lexicon_entries` (`status`);
