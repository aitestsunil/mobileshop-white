-- Idempotent migration for admin login rate limiting.
CREATE TABLE IF NOT EXISTS `login_attempts` (
  `email` text NOT NULL,
  `ip` text NOT NULL,
  `attempts` integer DEFAULT 0 NOT NULL,
  `locked_until` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `login_attempts_email_ip_idx` ON `login_attempts` (`email`, `ip`);
