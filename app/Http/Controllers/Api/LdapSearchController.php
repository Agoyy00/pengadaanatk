<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;

class LdapSearchController extends Controller
{
    /**
     * GET /api/ldap/search-users?query={keywords}
     * 
     * Mencari user di LDAP berdasarkan kata kunci (min 3 karakter).
     * Digunakan untuk autocomplete pada form Tambah User oleh Superadmin.
     */
    public function searchUsers(Request $request)
    {
        $query = trim($request->input('query', ''));

        // Validasi minimum 3 karakter
        if (strlen($query) < 3) {
            return response()->json([
                'status' => 'error',
                'message' => 'Kata kunci minimal 3 karakter.',
                'data' => []
            ], 422);
        }

        // Sanitasi input untuk LDAP filter (escape special chars)
        $safeQuery = ldap_escape($query, '', LDAP_ESCAPE_FILTER);

        $ldap_host = 'pdc.yarsi.ac.id';
        $ldap_port = 389;
        $ldap_dn   = 'dc=yarsi,dc=ac,dc=id';
        $timeout   = 3; // detik

        try {
            $ds = @ldap_connect($ldap_host, $ldap_port);

            $ldapConnected = false;
            $entries = null;

            if ($ds) {
                ldap_set_option($ds, LDAP_OPT_PROTOCOL_VERSION, 3);
                ldap_set_option($ds, LDAP_OPT_REFERRALS, 0);
                ldap_set_option($ds, LDAP_OPT_NETWORK_TIMEOUT, $timeout);

                if (@ldap_bind($ds)) {
                    $filter = "(|(uid=*{$safeQuery}*)(displayName=*{$safeQuery}*)(mail=*{$safeQuery}*))";
                    $attributes = ['uid', 'displayname', 'mail', 'ou', 'departmentnumber', 'jpegphoto', 'thumbnailphoto'];
                    $search = @ldap_search($ds, $ldap_dn, $filter, $attributes, 0, 10);

                    if ($search) {
                        $entries = @ldap_get_entries($ds, $search);
                        $ldapConnected = true;
                    }
                }
                @ldap_close($ds);
            }

            $results = [];

            if ($ldapConnected && $entries && $entries['count'] > 0) {
                for ($i = 0; $i < $entries['count']; $i++) {
                    $entry = $entries[$i];
                    $username = $entry['uid'][0] ?? null;
                    if (!$username) continue;

                    $photo = null;
                    if (!empty($entry['jpegphoto'][0])) {
                        $photo = 'data:image/jpeg;base64,' . base64_encode($entry['jpegphoto'][0]);
                    } elseif (!empty($entry['thumbnailphoto'][0])) {
                        $photo = 'data:image/jpeg;base64,' . base64_encode($entry['thumbnailphoto'][0]);
                    }

                    $results[] = [
                        'username'   => $username,
                        'name'       => $entry['displayname'][0] ?? ucwords(str_replace('.', ' ', $username)),
                        'email'      => $entry['mail'][0] ?? ($username . '@yarsi.ac.id'),
                        'department' => $entry['ou'][0] ?? ($entry['departmentnumber'][0] ?? '-'),
                        'photo'      => $photo,
                    ];
                }
            } else if (!$ldapConnected) {
                // Fallback Mock Data jika di luar jaringan kampus / LDAP timeout
                $mockLdap = [
                    ['username' => 'yoga.pandu', 'name' => 'Yoga Pandu Navyanto', 'email' => 'yoga.pandu@yarsi.ac.id', 'department' => 'Teknik Informatika'],
                    ['username' => 'pandu.navyanto', 'name' => 'Yoga Pandu Navyanto', 'email' => 'pandu@yarsi.ac.id', 'department' => 'Informatics Engineering'],
                    ['username' => 'alzkar.muhammad', 'name' => 'Muhammad Alzkar', 'email' => 'alzkar.muhammad@yarsi.ac.id', 'department' => 'Sistem Informasi'],
                    ['username' => 'yahya.perdana', 'name' => 'Yahya Perdana Putra', 'email' => 'yahya.perdana@yarsi.ac.id', 'department' => 'Fakultas Kedokteran'],
                    ['username' => 'ahmad.yahya', 'name' => 'Ahmad Yahya S.Kom', 'email' => 'ahmad.yahya@yarsi.ac.id', 'department' => 'Pusat Komputer & TI'],
                    ['username' => 'siti.nurhaliza', 'name' => 'Siti Nurhaliza', 'email' => 'siti.nurhaliza@yarsi.ac.id', 'department' => 'Fakultas Ekonomi'],
                    ['username' => 'budi.santoso', 'name' => 'Budi Santoso', 'email' => 'budi.santoso@yarsi.ac.id', 'department' => 'Biro Keuangan'],
                    ['username' => 'dewi.lestari', 'name' => 'Dewi Lestari M.M', 'email' => 'dewi.lestari@yarsi.ac.id', 'department' => 'Biro Administrasi Akademik'],
                ];

                $q = strtolower($query);
                foreach ($mockLdap as $mock) {
                    if (str_contains(strtolower($mock['username']), $q) ||
                        str_contains(strtolower($mock['name']), $q) ||
                        str_contains(strtolower($mock['email']), $q)) {
                        $results[] = $mock;
                    }
                }
            }

            // Cek mana yang sudah terdaftar di database lokal
            $registeredEmails = User::whereIn('email', array_map(fn($r) => $r['email'], $results))
                ->pluck('email')
                ->toArray();

            foreach ($results as &$result) {
                $result['is_registered'] = in_array($result['email'], $registeredEmails);
            }

            return response()->json([
                'status' => 'success',
                'data' => $results,
                'source' => $ldapConnected ? 'ldap' : 'mock_fallback'
            ]);

        } catch (\Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'Terjadi kesalahan saat menghubungi server LDAP: ' . $e->getMessage(),
                'data' => []
            ], 500);
        }
    }
}
