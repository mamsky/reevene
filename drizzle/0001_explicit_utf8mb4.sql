-- drizzle-orm 0.45 has no table-level charset/collation option (issue #638, open
-- since 2023-05-26), so the schema cannot declare it. Pinning it here makes the
-- guarantee travel with the migration instead of depending on server defaults.
-- utf8mb4 carries Indonesian text and emoji; utf8mb4_0900_ai_ci is MySQL 8.4's
-- default and gives the case/accent-insensitive matching slug uniqueness needs.
ALTER TABLE `user` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `session` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `account` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `verification` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `twoFactor` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `rateLimit` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `categories` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `products` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `productImages` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `banners` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `pages` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `orderSteps` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `socialLinks` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `siteSettings` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;--> statement-breakpoint
ALTER TABLE `auditLog` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;