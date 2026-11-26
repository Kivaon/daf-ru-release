CREATE TABLE `article_checks` (
	`tractate` text NOT NULL,
	`ref` text NOT NULL,
	`first_ref` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`severity` text DEFAULT 'none' NOT NULL,
	`issues_json` text DEFAULT '[]' NOT NULL,
	`article_updated_at` text NOT NULL,
	`batch_id` integer,
	`model` text,
	`error` text,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`tractate`, `ref`)
);
--> statement-breakpoint
CREATE INDEX `article_checks_status` ON `article_checks` (`status`);
--> statement-breakpoint
CREATE INDEX `article_checks_first` ON `article_checks` (`tractate`,`first_ref`);
--> statement-breakpoint
CREATE TABLE `check_batches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text NOT NULL,
	`provider_batch_id` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'submitting' NOT NULL,
	`tractate` text NOT NULL,
	`units_json` text NOT NULL,
	`requests_json` text NOT NULL,
	`submitted_at` text NOT NULL,
	`checked_at` text,
	`completed_at` text,
	`done_count` integer DEFAULT 0 NOT NULL,
	`total_count` integer DEFAULT 0 NOT NULL,
	`error` text
);
