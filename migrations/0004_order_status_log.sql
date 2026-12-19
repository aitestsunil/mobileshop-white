-- Idempotent migration for order status log and default WhatsApp order templates.
CREATE TABLE IF NOT EXISTS `order_status_log` (
  `id` text PRIMARY KEY NOT NULL,
  `order_id` text NOT NULL,
  `status` text NOT NULL,
  `note` text,
  `created_at` text NOT NULL,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT OR IGNORE INTO `settings` (`key`, `value`, `updated_at`) VALUES
  ('order_templates', '{"pending":"Hi {name}, your order {code} at {shop_name} for {price} is received.","confirmed":"Hi {name}, your order {code} at {shop_name} is confirmed!","packed":"Hi {name}, your order {code} is packed and ready.","shipped":"Hi {name}, your order {code} has been shipped!","delivered":"Hi {name}, thank you for shopping at {shop_name}! Order {code} delivered.","cancelled":"Hi {name}, your order {code} at {shop_name} has been cancelled."}', '2025-01-01T00:00:00.000Z');
