<?php

use Illuminate\Support\Facades\Route;

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BarangController;
use App\Http\Controllers\Api\PengajuanController;
use App\Http\Controllers\Api\PeriodeController;
use App\Http\Controllers\Api\UserManagementController;
use App\Http\Controllers\Api\LaporanController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\BarangUsulanController;
use App\Http\Controllers\Api\MonitoringController;
use App\Http\Controllers\Api\PengajuanAdminPdfController;
use App\Http\Controllers\Api\SupportTicketController;
use App\Http\Controllers\Api\StockOpnameController;
use App\Http\Controllers\Api\Superadmin\PengajuanPdfSuperadminController;
use App\Http\Controllers\Api\OptionController;
use App\Http\Controllers\Api\AnnouncementController;
use App\Http\Controllers\Api\LdapSearchController;
use App\Http\Controllers\Api\Superadmin\DashboardSuperadminController;
use App\Http\Controllers\Api\DashboardAdminController;
use App\Http\Controllers\Api\PengambilanBarangController;
use App\Http\Controllers\Api\KlaimBarangController;
use App\Http\Controllers\Api\DistribusiInternalController;
use App\Http\Controllers\Api\MonitoringStokRealController;
use App\Http\Controllers\Api\DataAtkController;

/*
|--------------------------------------------------------------------------
| Public API
|--------------------------------------------------------------------------
*/
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
Route::get('/periode/active', [PeriodeController::class, 'active']);

/*
|--------------------------------------------------------------------------
| Public Storage Files (Serves images/attachments directly from storage)
|--------------------------------------------------------------------------
*/
Route::get('/storage/{path}', function ($path) {
    if (str_contains($path, '..') || str_contains($path, '\\')) {
        abort(400, 'Invalid path');
    }

    // Blokir akses publik ke file lampiran dan dokumen sensitif
    $sensitiveFolders = ['lampiran_pengajuan', 'pengambilan', 'dokumen_rahasia'];
    foreach ($sensitiveFolders as $folder) {
        if (str_starts_with($path, $folder . '/') || $path === $folder) {
            abort(403, 'Akses langsung ke file ini ditolak. Gunakan rute terautentikasi.');
        }
    }

    if (\Illuminate\Support\Facades\Storage::disk('public')->exists($path)) {
        return response()->file(\Illuminate\Support\Facades\Storage::disk('public')->path($path));
    }

    if (file_exists(public_path('storage/' . $path))) {
        return response()->file(public_path('storage/' . $path));
    }

    abort(404, 'File not found');
})->where('path', '.*');

// Real-time Server-Sent Events (SSE) Notifications (Authenticates via Sanctum bearer token or query token)
Route::get('/notifications/stream', [NotificationController::class, 'stream']);

/*
|--------------------------------------------------------------------------
| Protected API (Sanctum)
|--------------------------------------------------------------------------
*/
Route::middleware('auth:sanctum')->group(function () {

    // Auth & Session
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);

    /*
    |----------------------------------------------------------------------
    | 1. SUPERADMIN ONLY (role:superadmin)
    |----------------------------------------------------------------------
    */
    Route::middleware('role:superadmin')->group(function () {
        // User Management
        Route::get('/users', [UserManagementController::class, 'index']);
        Route::post('/users', [UserManagementController::class, 'store']);
        Route::match(['put', 'patch'], '/users/{user}', [UserManagementController::class, 'update']);
        Route::delete('/users/{user}', [UserManagementController::class, 'destroy']);
        Route::post('/users/{user}/reset-unit', [UserManagementController::class, 'resetUnit']);

        // LDAP Autocomplete Search
        Route::get('/ldap/search-users', [LdapSearchController::class, 'searchUsers']);

        // Approval
        Route::get('/approval', [PengajuanController::class, 'approvalList']);
        Route::patch('/approval/{pengajuan}', [PengajuanController::class, 'approveBySuperAdmin']);

        // Stock Opname Approval Per Unit (Superadmin Only)
        Route::post('/stock-opname/approve-unit', [StockOpnameController::class, 'approveUnit']);

        // Superadmin Dashboard & PDF
        Route::prefix('superadmin')->group(function () {
            Route::get('/dashboard-summary', [DashboardSuperadminController::class, 'summary']);
            Route::get('/pengajuan/pdf/{pengajuan}', [PengajuanPdfSuperadminController::class, 'download']);
        });
    });

    /*
    |----------------------------------------------------------------------
    | 2. ADMIN & SUPERADMIN (role:admin,superadmin)
    |----------------------------------------------------------------------
    */
    Route::middleware('role:admin,superadmin')->group(function () {
        // Dashboard Admin Summary & Monitoring
        Route::get('/admin/dashboard-summary', [DashboardAdminController::class, 'summary']);
        Route::get('/monitoring/admin', [MonitoringController::class, 'adminLogs']);
        Route::get('/monitoring/user', [MonitoringController::class, 'userRequests']);
        Route::get('/analisis-barang', [PengajuanController::class, 'analisisBarang']);
        Route::get('/laporan/grafik-belanja', [LaporanController::class, 'grafikBelanja']);

        // Master Barang Mutations
        Route::post('/barang', [BarangController::class, 'store']);
        Route::post('/barang/bulk/delete', [BarangController::class, 'bulkDelete']);
        Route::post('/barang/import-excel', [BarangController::class, 'importExcel']);
        Route::post('/barang/import', [PengajuanController::class, 'importBarangATK']);
        Route::patch('/barang/{barang}/harga', [BarangController::class, 'updateHarga']);
        Route::post('/barang/{barang}/satuans', [BarangController::class, 'storeSatuan']);
        Route::delete('/barang-satuans/{id}', [BarangController::class, 'destroySatuan']);
        Route::patch('/barang/{barang}', [BarangController::class, 'update'])->whereNumber('barang');
        Route::delete('/barang/{barang}', [BarangController::class, 'destroy'])->whereNumber('barang');

        // Master Periode Mutations
        Route::post('/periode', [PeriodeController::class, 'storeOrUpdate']);
        Route::put('/periode/{id}', [PeriodeController::class, 'update']);
        Route::patch('/periode/{id}', [PeriodeController::class, 'update']);
        Route::delete('/periode/{periode}', [PeriodeController::class, 'destroy']);

        // Master Options Mutations
        Route::post('/options/{type}', [OptionController::class, 'store']);
        Route::put('/options/{id}', [OptionController::class, 'update']);
        Route::delete('/options/{id}', [OptionController::class, 'destroy']);

        // Klaim Barang
        Route::get('/klaim-barang', [KlaimBarangController::class, 'index']);
        Route::post('/klaim-barang/{id}/klaim', [KlaimBarangController::class, 'klaim']);
        Route::post('/klaim-barang/{pengajuan}/item/{item}/klaim', [KlaimBarangController::class, 'klaimItem']);

        // Monitoring Stok Opname Real & Export Excel
        Route::get('/monitoring-stok-real', [MonitoringStokRealController::class, 'index']);
        Route::get('/monitoring-stok-real/export', [MonitoringStokRealController::class, 'export']);

        // Stock Opname Verification & Approval
        Route::patch('/stock-opname/{id}/verify', [StockOpnameController::class, 'verify']);
        Route::patch('/stock-opname/{id}/approve', [StockOpnameController::class, 'approve']);
        Route::patch('/stock-opname/{id}/reject', [StockOpnameController::class, 'reject']);
        Route::patch('/stock-opname/{id}/reset', [StockOpnameController::class, 'reset']);
        Route::post('/stock-opname/bulk-verify', [StockOpnameController::class, 'bulkVerify']);
        Route::delete('/stock-opname/bulk-delete', [StockOpnameController::class, 'bulkDestroy']);
        Route::delete('/stock-opname/{id}', [StockOpnameController::class, 'destroy']);

        // Announcements Management
        Route::get('/announcements', [AnnouncementController::class, 'index']);
        Route::post('/announcements', [AnnouncementController::class, 'store']);
        Route::put('/announcements/{id}', [AnnouncementController::class, 'update']);
        Route::patch('/announcements/{id}/publish', [AnnouncementController::class, 'publish']);
        Route::delete('/announcements/{id}', [AnnouncementController::class, 'destroy']);
        Route::get('/announcements/{id}/read-receipts', [AnnouncementController::class, 'readReceipts']);

        // Verifikasi Status & Revisi Pengajuan oleh Admin/Superadmin
        Route::patch('/pengajuan/{pengajuan}/status', [PengajuanController::class, 'updateStatus']);
        Route::patch('/pengajuan/{pengajuan}/revisi', [PengajuanController::class, 'revisiItems']);

        // Support Tickets Admin actions
        Route::post('/admin/support-tickets/mark-all-read', [SupportTicketController::class, 'markAllRead']);
        Route::patch('/support-tickets/{id}/status', [SupportTicketController::class, 'updateStatus']);
        Route::delete('/support-tickets/{id}', [SupportTicketController::class, 'destroy']);
    });

    /*
    |----------------------------------------------------------------------
    | 3. COMMON AUTHENTICATED ROUTES (User, Admin, Superadmin)
    |----------------------------------------------------------------------
    */

    // Barang (Catalog viewing)
    Route::get('/barang', [BarangController::class, 'index']);
    Route::get('/barang/template-pengajuan', [PengajuanController::class, 'exportTemplate']);
    Route::get('/barang/{barang}/logs', [BarangController::class, 'logs']);
    Route::get('/barang/{barang}/satuans', [BarangController::class, 'getSatuans']);
    Route::get('/barang/{barang}', [BarangController::class, 'show'])->whereNumber('barang');

    // Periode Viewing
    Route::get('/periode', [PeriodeController::class, 'index']);

    // Master Options Viewing
    Route::get('/options/{type}', [OptionController::class, 'index']);

    // Pengajuan ATK
    Route::get('/pengajuan', [PengajuanController::class, 'index']);
    Route::post('/pengajuan', [PengajuanController::class, 'store']);
    Route::get('/pengajuan/template-export', [PengajuanController::class, 'exportTemplate']);
    Route::get('/pengajuan/trashed', [PengajuanController::class, 'trashed']);
    Route::patch('/pengajuan/{id}/restore', [PengajuanController::class, 'restore']);
    Route::get('/pengajuan/check/{user}', [PengajuanController::class, 'checkLimit']);
    Route::patch('/pengajuan/{pengajuan}/cancel', [PengajuanController::class, 'cancel']);
    Route::patch('/pengajuan/{pengajuan}/user-revisi', [PengajuanController::class, 'userRevisiItems']);
    Route::delete('/pengajuan/{pengajuan}/items/{item}', [PengajuanController::class, 'deleteItem']);
    Route::get('/pengajuan/{pengajuan}/revisions', [PengajuanController::class, 'getRevisionHistory']);
    Route::get('/pengajuan/user-statistik', [PengajuanController::class, 'userStatistik']);
    Route::delete('/pengajuan/{pengajuan}', [PengajuanController::class, 'destroy']);

    // Lampiran File Pengajuan
    Route::post('/pengajuan/{pengajuan}/lampiran', [PengajuanController::class, 'uploadLampiran'])->middleware('throttle:30,1');
    Route::get('/pengajuan/{pengajuan}/lampiran', [PengajuanController::class, 'getLampirans']);
    Route::get('/lampiran/{id}/download', [PengajuanController::class, 'downloadLampiran']);
    Route::delete('/lampiran/{id}', [PengajuanController::class, 'deleteLampiran']);
    Route::get('/pengajuan/{pengajuan}/pdf/bukti', [PengajuanController::class, 'downloadBuktiPdf']);
    Route::get('/pengajuan/{pengajuan}/pdf/admin', [PengajuanAdminPdfController::class, 'adminPdf']);

    // Pengambilan Barang (Serah Terima)
    Route::get('/pengambilan-barang', [PengambilanBarangController::class, 'index']);
    Route::get('/pengambilan-barang/{id}', [PengambilanBarangController::class, 'show']);
    Route::get('/pengajuan/{pengajuan}/pengambilan', [PengambilanBarangController::class, 'getByPengajuan']);
    Route::get('/pengajuan/{pengajuan}/handover-history', [PengambilanBarangController::class, 'getHandoverHistory']);
    Route::post('/pengajuan/{pengajuan}/pengambilan', [PengambilanBarangController::class, 'store']);
    Route::get('/pengambilan-barang/{id}/pdf', [PengambilanBarangController::class, 'downloadPdf']);

    // Distribusi Internal (Staff/Dosen)
    Route::get('/distribusi-internal/available-items', [DistribusiInternalController::class, 'availableItems']);
    Route::get('/distribusi-internal', [DistribusiInternalController::class, 'index']);
    Route::post('/distribusi-internal', [DistribusiInternalController::class, 'store']);

    // Data ATK (Inventaris Real Hasil Klaim untuk User & Superadmin)
    Route::get('/data-atk', [DataAtkController::class, 'index']);
    Route::get('/data-atk/pdf', [DataAtkController::class, 'downloadPdf']);

    // Notifications
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::patch('/notifications/mark-all-read', [NotificationController::class, 'markAllAsRead']);
    Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markAsRead']);

    // Barang Usulan
    Route::post('/barang-usulan', [BarangUsulanController::class, 'store'])->middleware('throttle:20,1');
    Route::get('/barang-usulan', [BarangUsulanController::class, 'index']);
    Route::get('/barang-usulan/statistik', [BarangUsulanController::class, 'statistik']);

    // Stock Opname
    Route::get('/stock-opname', [StockOpnameController::class, 'index']);
    Route::get('/stock-opname/export', [StockOpnameController::class, 'export']);
    Route::get('/stock-opname/draft-pengajuan', [StockOpnameController::class, 'draftPengajuan']);
    Route::post('/stock-opname', [StockOpnameController::class, 'store']);
    Route::post('/stock-opname/bulk', [StockOpnameController::class, 'bulkStore']);

    // Support Tickets (User + Participants)
    Route::get('/support-tickets/unread-count', [SupportTicketController::class, 'unreadCount']);
    Route::get('/support-tickets/unread-counts', [SupportTicketController::class, 'unreadCounts']);
    Route::get('/support-tickets', [SupportTicketController::class, 'index']);
    Route::post('/support-tickets', [SupportTicketController::class, 'store'])->middleware('throttle:20,1');
    Route::patch('/support-tickets/{id}/mark-read', [SupportTicketController::class, 'markTicketAsRead']);
    Route::get('/support-tickets/{id}', [SupportTicketController::class, 'show']);
    Route::post('/support-tickets/{id}/reply', [SupportTicketController::class, 'reply'])->middleware('throttle:30,1');

    // User Broadcast Announcements
    Route::get('/me/announcements', [AnnouncementController::class, 'myAnnouncements']);
    Route::get('/me/announcements/unread-count', [AnnouncementController::class, 'unreadCount']);
    Route::get('/me/announcements/history', [AnnouncementController::class, 'myHistory']);
    Route::get('/me/announcements/{id}', [AnnouncementController::class, 'show']);

});
