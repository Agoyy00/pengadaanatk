<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class BarangUsulanController extends Controller
{
    /**
     * GET /api/barang-usulan
     * Daftar seluruh usulan barang (dengan relasi user pembuat)
     */
    public function index(Request $request)
    {
        $user = $request->user();
        $query = DB::table('barang_usulan')
            ->leftJoin('users', 'barang_usulan.user_id', '=', 'users.id')
            ->select('barang_usulan.*', 'users.name as user_name', 'users.email as user_email', 'users.unit as user_unit')
            ->orderBy('barang_usulan.created_at', 'desc');

        if ($user && method_exists($user, 'isUser') && $user->isUser()) {
            $query->where('barang_usulan.user_id', $user->id);
        }

        if ($request->filled('search')) {
            $s = trim($request->search);
            $query->where(function ($q) use ($s) {
                $q->where('barang_usulan.nama_barang', 'like', "%{$s}%")
                  ->orWhere('users.name', 'like', "%{$s}%")
                  ->orWhere('users.unit', 'like', "%{$s}%");
            });
        }

        $data = $query->get();

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * GET /api/barang-usulan/statistik
     * Grafik jumlah usulan per nama barang
     */
    public function statistik()
    {
        $data = DB::table('barang_usulan')
            ->select('nama_barang', DB::raw('COUNT(*) as total'))
            ->groupBy('nama_barang')
            ->orderByDesc('total')
            ->get();

        return response()->json($data);
    }

    /**
     * POST /api/barang-usulan
     * Simpan usulan dari user
     */
    public function store(Request $request)
    {
        $user = $request->user();
        $validated = $request->validate([
            'nama_barang' => 'required|string|max:255',
            'user_id'     => 'nullable|exists:users,id',
        ]);

        $userId = ($user && method_exists($user, 'isUser') && $user->isUser())
            ? $user->id
            : ($validated['user_id'] ?? ($user ? $user->id : 1));

        DB::table('barang_usulan')->insert([
            'nama_barang' => $validated['nama_barang'],
            'user_id'     => $userId,
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Usulan barang berhasil disimpan',
        ]);
    }
}
