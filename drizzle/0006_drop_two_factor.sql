DROP TABLE IF EXISTS `twoFactor`;--> statement-breakpoint
ALTER TABLE `user` DROP COLUMN `twoFactorEnabled`;
