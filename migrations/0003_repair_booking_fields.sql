-- Repair booking extra fields + default repair slot & WhatsApp template settings.
ALTER TABLE `repair_bookings` ADD COLUMN `advance_paid` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `repair_bookings` ADD COLUMN `pickup_address` text;
--> statement-breakpoint
ALTER TABLE `repair_bookings` ADD COLUMN `device_color` text;
--> statement-breakpoint
ALTER TABLE `repair_bookings` ADD COLUMN `device_password_note` text;
--> statement-breakpoint
ALTER TABLE `repair_bookings` ADD COLUMN `estimated_ready_at` text;
--> statement-breakpoint
ALTER TABLE `repair_bookings` ADD COLUMN `delivered_at` text;
--> statement-breakpoint
ALTER TABLE `repair_bookings` ADD COLUMN `cancel_reason` text;
--> statement-breakpoint
INSERT OR IGNORE INTO `settings` (`key`, `value`, `updated_at`) VALUES
  ('repair_slots', '{"working_days":[1,2,3,4,5,6],"slots":["10:00 AM - 12:00 PM","12:00 PM - 02:00 PM","02:00 PM - 04:00 PM","04:00 PM - 06:00 PM","06:00 PM - 08:00 PM"],"max_per_slot":3}', '2025-01-01T00:00:00.000Z'),
  ('repair_templates', '{"booked":"Hi {{name}}, your repair booking {{code}} for {{device}} is confirmed at {{shop}}. Track: {{track_url}}","received":"Hi {{name}}, we have received your {{device}} (Booking {{code}}) at {{shop}}. Track: {{track_url}}","diagnosing":"Hi {{name}}, our technician is diagnosing your {{device}} ({{code}}). Track: {{track_url}}","awaiting_approval":"Hi {{name}}, your repair estimate for {{device}} ({{code}}) is {{price}}. Please reply to approve. Track: {{track_url}}","repairing":"Hi {{name}}, your {{device}} ({{code}}) is currently being repaired at {{shop}}. Track: {{track_url}}","ready":"Hi {{name}}, great news! Your {{device}} ({{code}}) is ready for pickup at {{shop}}. Amount: {{price}}. Track: {{track_url}}","delivered":"Hi {{name}}, thank you for choosing {{shop}}! Your {{device}} ({{code}}) has been delivered.","cancelled":"Hi {{name}}, your repair booking {{code}} at {{shop}} has been cancelled."}', '2025-01-01T00:00:00.000Z');
