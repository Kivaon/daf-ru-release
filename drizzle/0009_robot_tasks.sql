CREATE TABLE `robot_tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tractate` text NOT NULL,
	`perek` integer NOT NULL,
	`page` text NOT NULL,
	`refs_json` text NOT NULL,
	`task_text` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`claim_token` text,
	`lease_until` text,
	`error` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `robot_tasks_status` ON `robot_tasks` (`status`,`id`);
--> statement-breakpoint
CREATE INDEX `robot_tasks_perek` ON `robot_tasks` (`tractate`,`perek`);
--> statement-breakpoint
CREATE TABLE `robot_task_units` (
	`tractate` text NOT NULL,
	`first_ref` text NOT NULL,
	`task_id` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `robot_task_units_ref` ON `robot_task_units` (`tractate`,`first_ref`);
