CREATE INDEX `idx_mail_jobs_due` ON `mail_jobs` (`status`,`next_at`,`created_at`);
