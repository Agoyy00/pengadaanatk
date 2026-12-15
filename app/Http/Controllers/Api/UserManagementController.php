<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Auth;

class UserManagementController extends Controller
{
    /**
     * GET /api/users
     * (Untuk Super Admin melihat daftar user)
     */
    public function index()
    {
        // Mengambil semua user beserta relasi rolenya, diurutkan: Superadmin -> Admin -> User, lalu Nama
        $users = User::with('role')
            ->orderBy('role_id', 'asc')
            ->orderBy('name', 'asc')
            ->get();
        return response()->json($users, 200);
    }

    /**
     * POST /api/users
     * Super Admin menambah user baru.
     * Menerima data LDAP yang sudah di-fetch dari autocomplete search,
     * atau fallback ke input email manual (backward compatible).
     */
    public function store(Request $request)
    {
        $request->validate([
            'role'  => 'required'
        ]);

        // Ambil data dari request — mendukung 2 mode:
        // Mode 1 (LDAP Autocomplete): username, name, email sudah diisi dari search
        // Mode 2 (Legacy/Manual): hanya email yang diisi
        $username = $request->input('username');
        $displayName = $request->input('name');
        $email = $request->input('email');

        // Fallback: jika hanya email yang dikirim (backward compatible)
        if (!$username && $email) {
            $username = explode('@', $email)[0];
        }

        if (!$username) {
            return response()->json([
                'success' => false,
                'message' => 'Username tidak boleh kosong.'
            ], 422);
        }

        // Buat format nama default jika belum ada
        if (!$displayName) {
            $displayName = ucwords(str_replace('.', ' ', $username));
        }

        // Pastikan email berformat @yarsi.ac.id
        $finalEmail = str_contains($username, '@') ? $username : $username . '@yarsi.ac.id';

        // --- CEK BIAR TIDAK DUPLIKAT DI DATABASE RDS ---
        $existingUser = User::where('email', $finalEmail)->first();
        if ($existingUser) {
            return response()->json([
                'success' => false,
                'message' => "Gagal: User '{$username}' sudah terdaftar di sistem ATK."
            ], 400);
        }

        // --- VALIDASI LDAP (jika bukan dari autocomplete, tetap cek ke LDAP) ---
        if (!$request->input('from_ldap_search')) {
            $ldap_found = false;

            try {
                if (function_exists('ldap_connect')) {
                    $ds = @ldap_connect('pdc.yarsi.ac.id', 389);
                    if ($ds) {
                        ldap_set_option($ds, LDAP_OPT_PROTOCOL_VERSION, 3);
                        ldap_set_option($ds, LDAP_OPT_REFERRALS, 0);
                        ldap_set_option($ds, LDAP_OPT_NETWORK_TIMEOUT, 3);

                        if (@ldap_bind($ds)) {
                            $filter = "(uid=$username)";
                            $search = @ldap_search($ds, 'dc=yarsi,dc=ac,dc=id', $filter);
                            $info = @ldap_get_entries($ds, $search);

                            if ($info && $info['count'] > 0) {
                                $ldap_found = true;
                                $displayName = $info[0]['displayname'][0] ?? $displayName;
                            }
                        }
                        ldap_close($ds);
                    }
                }
            } catch (\Throwable $e) {
                $ldap_found = false;
            }

            if (!$ldap_found) {
                return response()->json([
                    'success' => false,
                    'message' => "Gagal: Username '$username' tidak terdaftar di sistem akun kampus YARSI."
                ], 404);
            }
        }

        // --- SIMPAN KE DATABASE ---
        $user = User::create([
            'name'     => $displayName,
            'email'    => $finalEmail,
            'role_id'  => $request->role === 'superadmin' ? 1 : ($request->role === 'admin' ? 2 : 3),
            'password' => bcrypt(\Illuminate\Support\Str::random(32)),
            'is_ldap'  => 1
        ]);

        return response()->json(['success' => true, 'user' => $user]);
    }

    /**
     * DELETE /api/users/{user}
     * Super Admin menghapus user
     */
    public function destroy(User $user)
    {
        if ($user->role_id === 1) {
            return response()->json([
                'success' => false,
                'message' => 'Akun Super Admin tidak boleh dihapus.'
            ], 400);
        }

        $user->delete();

        return response()->json([
            'success' => true,
            'message' => 'User berhasil dihapus.'
        ]);
    }

    /**
     * POST /api/users/{user}/reset-unit
     * Super Admin mereset unit user agar bisa memilih unit baru
     */
    public function resetUnit(User $user)
    {
        $user->unit = null;
        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Unit user berhasil direset.',
            'user' => $user,
        ]);
    }

    /**
     * PUT/PATCH /api/users/{user}
     * Super Admin mengubah data user (nama, role, unit)
     */
    public function update(Request $request, User $user)
    {
        $validated = $request->validate([
            'name'    => 'nullable|string|max:255',
            'role'    => 'nullable|string|in:superadmin,admin,user',
            'role_id' => 'nullable|integer|in:1,2,3',
            'unit'    => 'nullable|string|max:255',
        ]);

        if ($request->filled('name')) {
            $user->name = trim($validated['name']);
        }

        if ($request->filled('role')) {
            $user->role_id = match (strtolower($validated['role'])) {
                'superadmin' => 1,
                'admin'      => 2,
                default      => 3,
            };
        } elseif ($request->filled('role_id')) {
            $user->role_id = (int) $validated['role_id'];
        }

        if ($request->has('unit')) {
            $user->unit = $validated['unit'];
        }

        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Data user berhasil diperbarui.',
            'user'    => $user->load('role'),
        ]);
    }
}