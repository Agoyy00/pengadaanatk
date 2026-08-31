<?php

require __DIR__ . '/vendor/autoload.php';

$app = require __DIR__ . '/bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

echo "=== DIAGNOSTIC ATTACHMENT FILES ===\n\n";

$tickets = DB::table('support_tickets')->whereNotNull('attachment_url')->get();
$replies = DB::table('support_ticket_replies')->whereNotNull('attachment_url')->get();

echo "=== TICKETS WITH ATTACHMENTS ===\n";
foreach ($tickets as $ticket) {
    echo "ID: {$ticket->id}\n";
    echo "URL: {$ticket->attachment_url}\n";

    $filename = basename(parse_url($ticket->attachment_url, PHP_URL_PATH));
    echo "Filename: {$filename}\n";

    $publicPath = public_path('tickets/attachments/' . $filename);
    $storagePath = storage_path('app/public/tickets/attachments/' . $filename);
    $oldPublicPath = public_path('storage/tickets/attachments/' . $filename);

    echo "Check public/tickets/attachments/: " . (file_exists($publicPath) ? "EXISTS" : "NOT FOUND") . "\n";
    echo "Check storage/app/public/tickets/attachments/: " . (file_exists($storagePath) ? "EXISTS" : "NOT FOUND") . "\n";
    echo "Check public/storage/tickets/attachments/: " . (file_exists($oldPublicPath) ? "EXISTS" : "NOT FOUND") . "\n";
    echo "---\n";
}

echo "\n=== REPLIES WITH ATTACHMENTS ===\n";
foreach ($replies as $reply) {
    echo "ID: {$reply->id}\n";
    echo "URL: {$reply->attachment_url}\n";

    $filename = basename(parse_url($reply->attachment_url, PHP_URL_PATH));
    echo "Filename: {$filename}\n";

    $publicPath = public_path('tickets/attachments/' . $filename);
    $storagePath = storage_path('app/public/tickets/attachments/' . $filename);
    $oldPublicPath = public_path('storage/tickets/attachments/' . $filename);

    echo "Check public/tickets/attachments/: " . (file_exists($publicPath) ? "EXISTS" : "NOT FOUND") . "\n";
    echo "Check storage/app/public/tickets/attachments/: " . (file_exists($storagePath) ? "EXISTS" : "NOT FOUND") . "\n";
    echo "Check public/storage/tickets/attachments/: " . (file_exists($oldPublicPath) ? "EXISTS" : "NOT FOUND") . "\n";
    echo "---\n";
}

echo "\n=== FIX URLS ===\n";
echo "Run this SQL to fix URLs:\n\n";

foreach ($tickets as $ticket) {
    $oldUrl = $ticket->attachment_url;
    $filename = basename(parse_url($oldUrl, PHP_URL_PATH));
    $newUrl = url('/tickets/attachments/' . $filename);
    echo "UPDATE support_tickets SET attachment_url = '{$newUrl}' WHERE id = {$ticket->id};\n";
}

foreach ($replies as $reply) {
    $oldUrl = $reply->attachment_url;
    $filename = basename(parse_url($oldUrl, PHP_URL_PATH));
    $newUrl = url('/tickets/attachments/' . $filename);
    echo "UPDATE support_ticket_replies SET attachment_url = '{$newUrl}' WHERE id = {$reply->id};\n";
}
