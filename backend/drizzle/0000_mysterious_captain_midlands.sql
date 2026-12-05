CREATE TABLE `arena_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`n` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `arena_limits_expiry` ON `arena_limits` (`expires_at`);--> statement-breakpoint
CREATE TABLE `arena_rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`host_hash` text NOT NULL,
	`guest_hash` text,
	`state` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`expires_at` integer NOT NULL,
	`seen_w` integer DEFAULT 0 NOT NULL,
	`seen_b` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `arena_rooms_host_hash_unique` ON `arena_rooms` (`host_hash`);--> statement-breakpoint
CREATE INDEX `arena_rooms_expiry` ON `arena_rooms` (`expires_at`);