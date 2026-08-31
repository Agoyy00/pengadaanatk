<?php

use Illuminate\Support\Facades\Route;

Route::get('/pengajuan-baru', function () {
    return view('pengajuan.form');
});

Route::get('/download-template', function () {
    return response()->download(public_path('tempone_excel.csv'));
});

Route::get('/storage/{path}', function ($path) {
    if (str_contains($path, '..')) {
        abort(400, 'Invalid path');
    }

    if (\Illuminate\Support\Facades\Storage::disk('public')->exists($path)) {
        return response()->file(\Illuminate\Support\Facades\Storage::disk('public')->path($path));
    }

    if (file_exists(public_path('storage/' . $path))) {
        return response()->file(public_path('storage/' . $path));
    }

    if (file_exists(public_path($path))) {
        return response()->file(public_path($path));
    }

    abort(404, 'File not found');
})->where('path', '.*');