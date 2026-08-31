<?php

require __DIR__ . '/vendor/autoload.php';

$app = require __DIR__ . '/bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

echo "=== SERVER CONFIG CHECK ===\n\n";

echo "1. PHP Version: " . phpversion() . "\n";
echo "2. Server Software: " . ($_SERVER['SERVER_SOFTWARE'] ?? 'unknown') . "\n";
echo "3. Document Root: " . ($_SERVER['DOCUMENT_ROOT'] ?? 'unknown') . "\n";
echo "4. Symlink function available: " . (function_exists('symlink') ? 'YES' : 'NO') . "\n";

echo "\n=== PATHS ===\n";
echo "public_path(): " . public_path() . "\n";
echo "storage_path(): " . storage_path() . "\n";
echo "base_path(): " . base_path() . "\n";

echo "\n=== SYMLINK CHECK ===\n";
$linkPath = public_path('storage');
echo "public/storage exists: " . (file_exists($linkPath) ? 'YES' : 'NO') . "\n";
echo "public/storage is_link: " . (is_link($linkPath) ? 'YES' : 'NO') . "\n";
if (is_link($linkPath)) {
    echo "public/storage target: " . readlink($linkPath) . "\n";
    echo "target exists: " . (file_exists(readlink($linkPath)) ? 'YES' : 'NO') . "\n";
}

echo "\n=== ATTACHMENT FOLDERS ===\n";
$folders = [
    'public/tickets/attachments' => public_path('tickets/attachments'),
    'storage/app/public/tickets/attachments' => storage_path('app/public/tickets/attachments'),
    'public/storage/tickets/attachments' => public_path('storage/tickets/attachments'),
];

foreach ($folders as $name => $path) {
    echo "$name: " . (file_exists($path) ? 'EXISTS' : 'NOT FOUND') . "\n";
    if (file_exists($path)) {
        $files = glob($path . '/*');
        echo "  Files: " . count($files) . "\n";
        foreach (array_slice($files, 0, 3) as $f) {
            echo "  - " . basename($f) . " (" . filesize($f) . " bytes)\n";
        }
    }
}

echo "\n=== TEST FILE ACCESS ===\n";
$testFile = public_path('tickets/attachments/test.jpg');
if (!file_exists(dirname($testFile))) {
    mkdir(dirname($testFile), 0755, true);
    file_put_contents($testFile, 'test');
    echo "Created test file: $testFile\n";
}
echo "Test file exists: " . (file_exists($testFile) ? 'YES' : 'NO') . "\n";

echo "\n=== RECOMMENDATIONS ===\n";
if (!is_link($linkPath)) {
    echo "WARNING: public/storage symlink does not exist!\n";
    echo "  Create it by running: php artisan storage:link\n";
    echo "  Or manually create the symlink\n";
}

$storageAttachments = storage_path('app/public/tickets/attachments');
$publicAttachments = public_path('tickets/attachments');

if (file_exists($storageAttachments) && !file_exists($publicAttachments)) {
    echo "\nFiles exist in storage but not in public/tickets/attachments\n";
    echo "Option 1: Copy files from storage to public/tickets/attachments\n";
    echo "Option 2: Update TicketAttachmentController to serve from storage path\n";
}
