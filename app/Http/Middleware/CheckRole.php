<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckRole
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     * @param  string  ...$roles
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated.',
            ], 401);
        }

        // Determine user role string
        // 1 = superadmin, 2 = admin, 3 = user
        $userRole = null;
        if ($user->role && !empty($user->role->name)) {
            $userRole = strtolower(str_replace([' ', '_'], '', $user->role->name));
        } else {
            $userRole = match ((int) $user->role_id) {
                1 => 'superadmin',
                2 => 'admin',
                default => 'user',
            };
        }

        // Parse allowed roles
        $allowedRoles = [];
        foreach ($roles as $r) {
            foreach (explode(',', $r) as $part) {
                $clean = strtolower(trim(str_replace([' ', '_'], '', $part)));
                if (!empty($clean)) {
                    $allowedRoles[] = $clean;
                }
            }
        }

        // Superadmin always has access to administrative routes or if role matches
        if ($userRole === 'superadmin' || in_array($userRole, $allowedRoles, true)) {
            return $next($request);
        }

        return response()->json([
            'success' => false,
            'message' => 'Akses ditolak (403 Forbidden). Anda tidak memiliki izin untuk mengakses resource ini.',
        ], 403);
    }
}
