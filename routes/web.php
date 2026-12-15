<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'app'     => 'API Sistem Pengadaan ATK Universitas YARSI',
        'status'  => 'online',
        'version' => '1.0',
    ]);
});

Route::get('/pengajuan-baru', function () {
    return view('pengajuan.form');
});

Route::get('/download-template', function () {
    $file = public_path('templete_excel.csv');
    if (!file_exists($file)) {
        abort(404, 'File template tidak ditemukan.');
    }
    return response()->download($file, 'template_barang_atk.csv');
});

Route::get('/storage/{path}', function ($path) {
    if (str_contains($path, '..') || str_contains($path, '\\')) {
        abort(400, 'Invalid path');
    }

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