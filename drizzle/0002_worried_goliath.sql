ALTER TABLE `twoFactor` ADD `verified` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `twoFactor` ADD `failedVerificationCount` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `twoFactor` ADD `lockedUntil` timestamp;