ALTER TABLE `products` ADD `discountType` enum('none','percent','amount') DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `products` ADD `discountValue` int unsigned DEFAULT 0 NOT NULL;