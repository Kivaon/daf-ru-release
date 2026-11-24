ALTER TABLE `robot_tasks` ADD `run_id` integer;
--> statement-breakpoint
ALTER TABLE `robot_tasks` ADD `batch_id` integer;
--> statement-breakpoint
CREATE INDEX `robot_tasks_run` ON `robot_tasks` (`run_id`);
--> statement-breakpoint
CREATE TABLE `robot_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tractate` text NOT NULL,
	`perek` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`provider` text NOT NULL,
	`wave_size` integer NOT NULL,
	`total_tasks` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`finished_at` text
);
--> statement-breakpoint
CREATE TABLE `robot_batches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` integer NOT NULL,
	`provider` text NOT NULL,
	`provider_batch_id` text NOT NULL,
	`status` text DEFAULT 'submitted' NOT NULL,
	`task_ids_json` text NOT NULL,
	`requests_json` text NOT NULL,
	`submitted_at` text NOT NULL,
	`checked_at` text,
	`completed_at` text,
	`done_count` integer DEFAULT 0 NOT NULL,
	`total_count` integer DEFAULT 0 NOT NULL,
	`ok_count` integer DEFAULT 0 NOT NULL,
	`failed_count` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`error` text
);
--> statement-breakpoint
CREATE TABLE `robot_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text NOT NULL,
	`level` text NOT NULL,
	`run_id` integer,
	`tractate` text,
	`perek` integer,
	`message` text NOT NULL
);
