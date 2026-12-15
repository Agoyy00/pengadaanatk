<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DistribusiInternal;
use App\Models\StockOpname;
use App\Models\Pengajuan;
use App\Models\PengajuanItem;
use App\Models\Barang;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DistribusiInternalController extends Controller
{
    /**
     * GET /api/distribusi-internal/available-items
     * Mengambil daftar barang yang dimiliki oleh user dalam Stok Opname atau pernah diajukan.
     * HANYA menampilkan barang milik user (bukan seluruh master barang).
     */
    public function availableItems(Request $request)
    {
        $user = $request->user();
        $userId = $user->id;

        // 1. Ambil semua barang dari StockOpname milik user ini
        $stockOpnames = StockOpname::with('barang')
            ->where('user_id', $userId)
            ->get();

        $barangMap = [];

        foreach ($stockOpnames as $so) {
            if (!$so->barang) continue;

            $sisaStok = $so->hasil_verifikasi !== null
                ? (int)$so->hasil_verifikasi
                : (int)$so->stok_fisik;

            $barangMap[$so->barang_id] = [
                'barang_id'   => $so->barang_id,
                'nama'        => $so->barang->nama,
                'kode'        => $so->barang->kode,
                'satuan'      => $so->satuan ?: ($so->barang->satuan ?? 'Pcs'),
                'sisa_stok'   => $sisaStok,
                'unit'        => $so->unit,
                'source'      => 'stock_opname',
            ];
        }

        // 2. Ambil barang dari pengajuan user yang pernah disetujui jika belum tercakup di stock opname
        $pengajuanItems = PengajuanItem::whereHas('pengajuan', function ($q) use ($userId) {
                $q->where('user_id', $userId);
            })
            ->with(['barang', 'pengajuan'])
            ->get();

        foreach ($pengajuanItems as $pi) {
            if (!$pi->barang) continue;

            if (!isset($barangMap[$pi->barang_id])) {
                $barangMap[$pi->barang_id] = [
                    'barang_id'   => $pi->barang_id,
                    'nama'        => $pi->barang->nama,
                    'kode'        => $pi->barang->kode,
                    'satuan'      => $pi->barang->satuan ?? 'Pcs',
                    'sisa_stok'   => (int)($pi->sisa_stok ?? 0),
                    'unit'        => $pi->pengajuan->unit ?? $user->unit,
                    'source'      => 'pengajuan',
                ];
            }
        }

        // Urutkan berdasarkan nama barang
        $items = array_values($barangMap);
        usort($items, function ($a, $b) {
            return strcmp(strtolower($a['nama']), strtolower($b['nama']));
        });

        return response()->json([
            'success' => true,
            'items'   => $items,
        ]);
    }

    /**
     * GET /api/distribusi-internal
     * Riwayat transaksi distribusi internal user
     */
    public function index(Request $request)
    {
        $user = $request->user();
        $query = DistribusiInternal::with(['barang', 'user'])
            ->orderBy('created_at', 'desc');

        // Jika user biasa, hanya tampilkan milik sendiri
        if ($user->isUser()) {
            $query->where('user_id', $user->id);
        } else {
            // Admin/Superadmin bisa filter per user_id atau unit jika diberikan
            if ($request->filled('user_id') && $request->user_id !== 'all') {
                $query->where('user_id', $request->user_id);
            }
            if ($request->filled('unit') && $request->unit !== 'all') {
                $query->where('unit', $request->unit);
            }
        }

        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('nama_pengambil', 'like', "%{$s}%")
                  ->orWhere('status_pengambil', 'like', "%{$s}%")
                  ->orWhere('keperluan', 'like', "%{$s}%")
                  ->orWhereHas('barang', function ($bq) use ($s) {
                      $bq->where('nama', 'like', "%{$s}%")
                         ->orWhere('kode', 'like', "%{$s}%");
                  });
            });
        }

        $records = $query->paginate($request->input('per_page', 25));

        return response()->json([
            'success' => true,
            'data'    => $records->items(),
            'meta'    => [
                'current_page' => $records->currentPage(),
                'last_page'    => $records->lastPage(),
                'total'        => $records->total(),
            ],
        ]);
    }

    /**
     * POST /api/distribusi-internal
     * Catat pengambilan barang & kurangi Sisa Stok (Stok Opname) milik user secara otomatis
     */
    public function store(Request $request)
    {
        $user = $request->user();
        $userId = $user->id;

        $validated = $request->validate([
            'nama_pengambil'   => 'required|string|max:255',
            'status'           => 'required|string|in:Staff,Dosen,staff,dosen',
            'barang_id'        => 'required|integer|exists:barangs,id',
            'jumlah'           => 'required|integer|min:1',
            'keperluan'        => 'nullable|string|max:1000',
        ]);

        $formattedStatus = ucfirst(strtolower($validated['status']));
        $barangId = (int)$validated['barang_id'];
        $jumlahAmbil = (int)$validated['jumlah'];

        return DB::transaction(function () use ($user, $userId, $barangId, $jumlahAmbil, $formattedStatus, $validated, $request) {
            // 1. Cari record StockOpname user untuk barang ini (dengan lock)
            $stockOpname = StockOpname::where('user_id', $userId)
                ->where('barang_id', $barangId)
                ->lockForUpdate()
                ->first();

            if (!$stockOpname) {
                return response()->json([
                    'success' => false,
                    'message' => 'Barang ini tidak ditemukan di dalam daftar stok opname Anda. Hanya barang yang ada di stok Anda yang dapat didistribusikan.',
                ], 422);
            }

            $currentStok = $stockOpname->hasil_verifikasi !== null
                ? (int)$stockOpname->hasil_verifikasi
                : (int)$stockOpname->stok_fisik;

            if ($currentStok < $jumlahAmbil) {
                return response()->json([
                    'success' => false,
                    'message' => "Jumlah pengambilan ({$jumlahAmbil}) melebihi Sisa Stok yang tersedia ({$currentStok}).",
                ], 422);
            }

            // 2. Kurangi stok fisik dan hasil verifikasi
            $stokFisikBaru = max(0, (int)$stockOpname->stok_fisik - $jumlahAmbil);
            $hasilVerifikasiBaru = $stockOpname->hasil_verifikasi !== null
                ? max(0, (int)$stockOpname->hasil_verifikasi - $jumlahAmbil)
                : $stokFisikBaru;

            $stockOpname->update([
                'stok_fisik'       => $stokFisikBaru,
                'hasil_verifikasi' => $hasilVerifikasiBaru,
                'selisih'          => $hasilVerifikasiBaru - (int)$stockOpname->stok_sistem,
            ]);

            // 3. Catat transaksi distribusi internal
            $distribusi = DistribusiInternal::create([
                'user_id'          => $userId,
                'unit'             => $stockOpname->unit ?: $user->unit,
                'barang_id'        => $barangId,
                'nama_pengambil'   => $validated['nama_pengambil'],
                'status_pengambil' => $formattedStatus,
                'jumlah'           => $jumlahAmbil,
                'keperluan'        => $validated['keperluan'] ?? null,
                'tanggal'          => now(),
            ]);

            return response()->json([
                'success'    => true,
                'message'    => "Pengambilan barang oleh {$validated['nama_pengambil']} ({$formattedStatus}) berhasil dicatat. Sisa stok barang telah berkurang dari {$currentStok} menjadi {$hasilVerifikasiBaru}.",
                'data'       => $distribusi->load('barang'),
                'sisa_stok'  => $hasilVerifikasiBaru,
            ], 201);
        });
    }
}
