<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $authUser = $request->user();

        // Enforce ownership: user biasa hanya boleh mengakses notifikasinya sendiri
        if ($authUser && method_exists($authUser, 'isUser') && $authUser->isUser()) {
            $userId = $authUser->id;
            $role = 'user';
        } else {
            $userId = $request->query('user_id', $authUser ? $authUser->id : null);
            $role = strtolower($request->query('role', ''));
        }

        if (!$userId) {
            return response()->json(['success' => false, 'message' => 'user_id diperlukan'], 422);
        }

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

    public function markAsRead(Request $request, Notification $notification)
    {
        $authUser = $request->user();
        if ($authUser && method_exists($authUser, 'isUser') && $authUser->isUser() && $notification->user_id !== $authUser->id) {
            return response()->json(['success' => false, 'message' => 'Unauthorized'], 403);
        }

        $notification->is_read = true;
        $notification->save();

        return response()->json([
            'success' => true,
            'message' => 'Notifikasi ditandai sudah dibaca',
        ]);
    }

    public function markAllAsRead(Request $request)
    {
        $authUser = $request->user();

        // Enforce ownership: user biasa hanya boleh menandai notifikasinya sendiri
        if ($authUser && method_exists($authUser, 'isUser') && $authUser->isUser()) {
            $userId = $authUser->id;
        } else {
            $userId = $request->input('user_id', $request->query('user_id', $authUser ? $authUser->id : null));
        }

        if (!$userId) {
            return response()->json(['success' => false, 'message' => 'user_id diperlukan'], 422);
        }

        Notification::where('user_id', $userId)
            ->where('is_read', false)
            ->update(['is_read' => true]);

        return response()->json([
            'success' => true,
            'message' => 'Semua notifikasi ditandai sudah dibaca',
        ]);
    }

    /**
     * GET /api/notifications/stream
     * Server-Sent Events (SSE) stream for real-time notifications
     */
    public function stream(Request $request)
    {
        $user = $request->user('sanctum');

        if (!$user && $request->filled('token')) {
            $personalAccessToken = \Laravel\Sanctum\PersonalAccessToken::findToken($request->query('token'));
            if ($personalAccessToken && (!$personalAccessToken->expires_at || $personalAccessToken->expires_at->isFuture())) {
                $user = $personalAccessToken->tokenable;
            }
        }

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated.'
            ], 401);
        }

        $role = strtolower($request->query('role', ''));

        $response = new \Symfony\Component\HttpFoundation\StreamedResponse(function () use ($user, $role) {
            if (ob_get_level() > 0) {
                ob_end_clean();
            }

            // Keep connection alive for 25 seconds, sending notification snapshots every 5 seconds
            $startTime = time();

            while (time() - $startTime < 25) {
                if (connection_aborted()) {
                    break;
                }

                $query = Notification::where('user_id', $user->id);

                if ($role === 'user' || $role === 'pemohon' || (method_exists($user, 'isUser') && $user->isUser())) {
                    $query->where(function ($q) {
                        $q->where('title', '!=', 'Tiket Support Baru')
                          ->where('message', 'not like', 'User % membuat tiket%')
                          ->where('message', 'not like', 'User % mengirim balasan%');
                    });
                }

                $notifications = $query->orderBy('created_at', 'desc')->take(20)->get();
                $unreadCount = $notifications->where('is_read', false)->count();

                $payload = json_encode([
                    'success'       => true,
                    'unread_count'  => $unreadCount,
                    'notifications' => $notifications,
                    'timestamp'     => now()->toIso8601String(),
                ]);

                echo "event: notifications\n";
                echo "data: {$payload}\n\n";

                flush();

                sleep(5);
            }
        });

        $response->headers->set('Content-Type', 'text/event-stream');
        $response->headers->set('Cache-Control', 'no-cache, no-transform');
        $response->headers->set('Connection', 'keep-alive');
        $response->headers->set('X-Accel-Buffering', 'no');

        return $response;
    }
}
