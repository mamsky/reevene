CREATE TABLE `productVariants` (
	`id` varchar(36) NOT NULL,
	`productId` varchar(36) NOT NULL,
	`size` varchar(40) NOT NULL,
	`stock` int unsigned NOT NULL DEFAULT 0,
	`sortOrder` int NOT NULL DEFAULT 0,
	CONSTRAINT `productVariants_id` PRIMARY KEY(`id`),
	CONSTRAINT `productVariants_product_size_unique` UNIQUE(`productId`,`size`)
);
--> statement-breakpoint
ALTER TABLE `productVariants` ADD CONSTRAINT `productVariants_productId_fk` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `productVariants_product_sort_idx` ON `productVariants` (`productId`,`sortOrder`);