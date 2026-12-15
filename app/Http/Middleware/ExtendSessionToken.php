<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ExtendSessionToken
{
    /**
     * Handle an incoming request.
     * If user is authenticated via a 'session-token' (without Remember Me),
     * extend the expiration time by 3 hours from current active request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $user = $request->user();
        if ($user && $token = $user->currentAccessToken()) {
            // Only extend session tokens (non-remember tokens)
            if (is_array($token->abilities) && in_array('session', $token->abilities)) {
                // Throttle updates: only touch expires_at if at least 2 minutes have elapsed since last update
                $lastUsed = $token->updated_at ?? $token->created_at;
                if (!$lastUsed || $lastUsed->diffInMinutes(now()) >= 2) {
                    $token->forceFill(['expires_at' => now()->addHours(3)])->save();
                }
            }
        }

        return $response;
    }
}
