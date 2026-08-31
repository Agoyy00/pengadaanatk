<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $request->validate([
            'user_id' => 'required|integer|exists:users,id',
        ]);

        $userId = $request->query('user_id');
        $role = strtolower($request->query('role', ''));

        $query = Notification::where('user_id', $userId);

        if ($role === 'user' || $role === 'pemohon') {
            // Untuk pemohon/user biasa, sembunyikan notifikasi yang ditujukan untuk admin:
            // 1. Notifikasi ada user lain membuat tiket baru
            // 2. Notifikasi user mengirim balasan (yang ditujukan ke admin)
            $query->where(function ($q) {
                $q->where('title', '!=', 'Tiket Support Baru')
                  ->where('message', 'not like', 'User % membuat tiket%')
                  ->where('message', 'not like', 'User % mengirim balasan%');
            });
        }

        $data = $query->orderBy('created_at', 'desc')->get();

        return response()->json([
            'success' => true,
            'notifications' => $data,
        ]);
    }
    public function markAsRead(Notification $notification)
    {
        $notification->is_read = true;
        $notification->save();

        return response()->json([
            'success' => true,
            'message' => 'Notifikasi ditandai sudah dibaca',
        ]);
    }

    public function markAllAsRead(Request $request)
    {
        $request->validate([
            'user_id' => 'required|integer|exists:users,id',
        ]);

        $userId = $request->query('user_id');

        Notification::where('user_id', $userId)
            ->where('is_read', false)
            ->update(['is_read' => true]);

        return response()->json([
            'success' => true,
            'message' => 'Semua notifikasi ditandai sudah dibaca',
        ]);
    }
}
