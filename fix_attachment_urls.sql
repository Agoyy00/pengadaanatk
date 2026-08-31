-- Run this SQL on production database to fix existing attachment URLs
-- Change old /storage/tickets/attachments/ URLs to /tickets/attachments/

UPDATE support_tickets 
SET attachment_url = REPLACE(attachment_url, '/tickets/attachments/', '/storage/tickets/attachments/')
WHERE attachment_url LIKE '%/tickets/attachments/%' AND attachment_url NOT LIKE '%/storage/tickets/attachments/%';

UPDATE support_ticket_replies 
SET attachment_url = REPLACE(attachment_url, '/tickets/attachments/', '/storage/tickets/attachments/')
WHERE attachment_url LIKE '%/tickets/attachments/%' AND attachment_url NOT LIKE '%/storage/tickets/attachments/%';
