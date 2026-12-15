<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        // 1. Validasi Input dari React
        $request->validate([
            'email'    => 'required', 
            'password' => 'required',
        ]);

        $rawInput = trim($request->email);
        $password = $request->password;

        $username = explode('@', $rawInput)[0];
        $fullEmail = str_contains($rawInput, '@') ? $rawInput : $username . '@yarsi.ac.id';

        // Cari user yang emailnya cocok eksak (bukan LIKE prefix yang rentan salah sasaran)
        $user = User::with('role')
            ->where('email', $fullEmail)
            ->orWhere('email', $rawInput)
            ->first();

        $ldap_success = false;
        $ldap_attributes = [];
        $ldap_host = 'pdc.yarsi.ac.id';
        $ldap_dn   = 'dc=yarsi,dc=ac,dc=id';

        // 3. Proses Koneksi LDAP (jika ekstensi php-ldap tersedia)
        if (function_exists('ldap_connect')) {
            try {
                $ds = @ldap_connect($ldap_host, 389);
                if ($ds) {
                    ldap_set_option($ds, LDAP_OPT_PROTOCOL_VERSION, 3);
                    ldap_set_option($ds, LDAP_OPT_REFERRALS, 0);
                    ldap_set_option($ds, LDAP_OPT_NETWORK_TIMEOUT, 2);

                    // Bind Awal (Anonymous) untuk mencari user dengan sanitasi filter
                    if (@ldap_bind($ds)) {
                        $safeUsername = ldap_escape($username, '', LDAP_ESCAPE_FILTER);
                        $filter = "(uid=$safeUsername)";
                        $search = @ldap_search($ds, $ldap_dn, $filter);
                        $info = @ldap_get_entries($ds, $search);

                        if ($info && $info['count'] > 0) {
                            $user_dn = $info[0]['dn'];
                            
                            // Ambil nama asli dari LDAP jika ada
                            $ldap_attributes['name'] = $info[0]['displayname'][0] ?? $username;
                            
                            // Verifikasi Password dengan Bind menggunakan DN user asli
                            if (@ldap_bind($ds, $user_dn, $password)) {
                                $ldap_success = true;
                            }
                        }
                    }
                    @ldap_close($ds);
                }
            } catch (\Throwable $e) {
                $ldap_success = false;
            }
        }

        // 4. Proses Database Lokal (MySQL) jika LDAP berhasil
        if ($ldap_success) {
            // Cari user yang sudah didaftarkan Superadmin tadi
            $user = User::with('role')
                ->where('email', $fullEmail)
                ->orWhere('email', $rawInput)
                ->first();

            if (!$user) {
                return response()->json([
                    'success' => false,
                    'message' => "Anda belum diberi akses. Silakan hubungi Superadmin.",
                ], 403);
            }

            // 2. AMBIL NAMA ASLI DARI LDAP (Display Name)
            $fullName = $info[0]['displayname'][0] ?? $user->name;

            // 3. UPDATE NAMA DI DATABASE LOKAL
            $user->update([
                'name'    => $fullName,
                'is_ldap' => 1,
            ]);

            $remember = $request->boolean('remember', false);
            $expiresAt = $remember ? now()->addHours(24) : now()->addHours(3);
            $tokenName = $remember ? 'remember-token' : 'session-token';
            $abilities = $remember ? ['remember'] : ['session'];
            $token = $user->createToken($tokenName, $abilities, $expiresAt)->plainTextToken;

            return response()->json([
                'success'    => true,
                'token'      => $token,
                'expires_at' => $expiresAt->toIso8601String(),
                'remember'   => $remember,
                'user'       => [
                    'id'                  => $user->id,
                    'name'                => $user->name,
                    'email'               => $user->email,
                    'role'                => $user->role ? $user->role->name : ($user->role_id === 1 ? 'superadmin' : ($user->role_id === 2 ? 'admin' : 'user')),
                    'unit'                => $user->unit,
                    'unit_tahun_akademik' => $user->unit_tahun_akademik,
                ],
            ]);
        }

        // 5. Fallback ke Login Lokal Database (untuk akun lokal / seeder / saat LDAP offline)
        if ($user && Hash::check($password, $user->password)) {
            $remember = $request->boolean('remember', false);
            $expiresAt = $remember ? now()->addHours(24) : now()->addHours(3);
            $tokenName = $remember ? 'remember-token' : 'session-token';
            $abilities = $remember ? ['remember'] : ['session'];
            $token = $user->createToken($tokenName, $abilities, $expiresAt)->plainTextToken;

            return response()->json([
                'success'    => true,
                'token'      => $token,
                'expires_at' => $expiresAt->toIso8601String(),
                'remember'   => $remember,
                'user'       => [
                    'id'                  => $user->id,
                    'name'                => $user->name,
                    'email'               => $user->email,
                    'role'                => $user->role ? $user->role->name : ($user->role_id === 1 ? 'superadmin' : ($user->role_id === 2 ? 'admin' : 'user')),
                    'unit'                => $user->unit,
                    'unit_tahun_akademik' => $user->unit_tahun_akademik,
                ],
            ]);
        }

        // 6. Jika Password LDAP & Lokal Salah
        return response()->json([
            'success' => false,
            'message' => 'Username atau Password salah.',
        ], 401);
    }

    /**
     * POST /api/logout
     */
    public function logout(Request $request)
    {
        if ($request->user()) {
            $token = $request->user()->currentAccessToken();
            if ($token) {
                $token->delete();
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'Logout berhasil. Token telah dicabut.',
        ]);
    }

    /**
     * GET /api/me
     */
    public function me(Request $request)
    {
        $user = $request->user()->load('role');

        return response()->json([
            'success' => true,
            'user'    => [
                'id'                  => $user->id,
                'name'                => $user->name,
                'email'               => $user->email,
                'role'                => $user->role ? $user->role->name : ($user->role_id === 1 ? 'superadmin' : ($user->role_id === 2 ? 'admin' : 'user')),
                'unit'                => $user->unit,
                'unit_tahun_akademik' => $user->unit_tahun_akademik,
            ],
        ]);
    }
}