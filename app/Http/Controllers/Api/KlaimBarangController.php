<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pengajuan;
use App\Models\PengajuanItem;
use App\Models\StockOpname;
use App\Models\Barang;
use App\Models\Notification;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;

class KlaimBarangController extends Controller
{
    /**
     * GET /api/klaim-barang
     * Daftar pengajuan user yang berstatus 'disetujui' / 'sebagian_diklaim' / 'selesai'
     * Siap diklaim oleh Admin / Superadmin
     */
    public function index(Request $request)
    {
        $user = $request->user();
        if ($user->isUser()) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya Admin dan Superadmin yang berhak mengakses halaman klaim barang.'
            ], 403);
        }

        $statusFilter = $request->query('status', 'active'); // 'active' | 'selesai' | 'all'

        $query = Pengajuan::with(['user', 'items.barang', 'items.claimedBy', 'verifiedBy', 'approvedBy'])
            ->orderBy('approved_at', 'desc')
            ->orderBy('updated_at', 'desc');

        if ($statusFilter === 'selesai') {
            $query->where('status', 'selesai');
        } elseif ($statusFilter === 'all') {
            $query->whereIn('status', ['disetujui', 'approved', 'sebagian_diklaim', 'selesai']);
        } else {
            // Default 'active': pengajuan disetujui / sebagian diklaim yang belum semua itemnya selesai
            $query->whereIn('status', ['disetujui', 'approved', 'sebagian_diklaim']);
        }

        // Filter per user
        if ($request->filled('user_id') && $request->user_id !== 'all') {
            $query->where('user_id', $request->user_id);
        }

        // Filter per unit
        if ($request->filled('unit') && $request->unit !== 'all') {
            $query->where('unit', $request->unit);
        }

        // Filter per tahun akademik
        if ($request->filled('tahun_akademik') && $request->tahun_akademik !== 'all') {
            $query->where('tahun_akademik', $request->tahun_akademik);
        }

        // Search pemohon / unit / barang
        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('nama_pemohon', 'like', "%{$s}%")
                  ->orWhere('unit', 'like', "%{$s}%")
                  ->orWhere('tahun_akademik', 'like', "%{$s}%")
                  ->orWhereHas('user', function ($uq) use ($s) {
                      $uq->where('name', 'like', "%{$s}%")
                         ->orWhere('email', 'like', "%{$s}%");
                  })
                  ->orWhereHas('items.barang', function ($bq) use ($s) {
                      $bq->where('nama', 'like', "%{$s}%")
                         ->orWhere('kode', 'like', "%{$s}%");
                  });
            });
        }

        $pengajuans = $query->get();

        // [PERF-01] Batch query untuk mencegah N+1 Query:
        $userIds = $pengajuans->pluck('user_id')->unique()->filter()->values();
        $barangIds = $pengajuans->flatMap(function ($p) {
            return $p->items->pluck('barang_id');
        })->unique()->filter()->values();

        $stockOpnameMap = StockOpname::whereIn('user_id', $userIds)
            ->whereIn('barang_id', $barangIds)
            ->get()
            ->keyBy(function ($so) {
                return $so->user_id . '_' . $so->barang_id;
            });

        // Ambil stok opname saat ini untuk setiap item pengajuan agar admin bisa melihat sisa stok awal
        $data = $pengajuans->map(function ($p) use ($stockOpnameMap) {
            $totalItems = $p->items->count();
            $claimedCount = 0;

            $itemsWithCurrentStock = $p->items->map(function ($item) use ($p, &$claimedCount, $stockOpnameMap) {
                if ($item->is_claimed) {
                    $claimedCount++;
                }

                $key = $p->user_id . '_' . $item->barang_id;
                $so = $stockOpnameMap->get($key);

                $currentSisaStok = $so
                    ? ($so->hasil_verifikasi !== null ? (int)$so->hasil_verifikasi : (int)$so->stok_fisik)
                    : (int)$item->sisa_stok;

                $qtyDisetujui = $item->jumlah_disetujui !== null
                    ? (int)$item->jumlah_disetujui
                    : (int)$item->jumlah_diajukan;

                $itemArray = $item->toArray();
                $itemArray['is_claimed'] = (bool) $item->is_claimed;
                $itemArray['claimed_at'] = $item->claimed_at ? $item->claimed_at->format('Y-m-d H:i:s') : null;
                $itemArray['claimed_by_name'] = $item->claimedBy?->name;
                $itemArray['sisa_stok_sekarang'] = $currentSisaStok;
                $itemArray['qty_klaim'] = $qtyDisetujui;
                $itemArray['estimasi_stok_akhir'] = $currentSisaStok + $qtyDisetujui;
                return $itemArray;
            });

            $isAllClaimed = ($totalItems > 0 && $claimedCount === $totalItems) || strtolower($p->status) === 'selesai';
            $claimStatus = $isAllClaimed ? 'selesai' : ($claimedCount > 0 ? 'sebagian_diklaim' : 'menunggu');

            $pArray = $p->toArray();
            $pArray['items_detail'] = $itemsWithCurrentStock;
            $pArray['total_items_count'] = $totalItems;
            $pArray['claimed_items_count'] = $claimedCount;
            $pArray['unclaimed_items_count'] = max(0, $totalItems - $claimedCount);
            $pArray['is_all_claimed'] = $isAllClaimed;
            $pArray['claim_status'] = $claimStatus;
            return $pArray;
        });

        // Summary metrics
        $uniqueUsers = $pengajuans->pluck('user_id')->unique()->count();
        $totalItemsCount = $pengajuans->sum(function ($p) {
            return $p->items->sum(function ($i) {
                return $i->jumlah_disetujui !== null ? (int)$i->jumlah_disetujui : (int)$i->jumlah_diajukan;
            });
        });

        return response()->json([
            'success' => true,
            'total_pengajuan' => $pengajuans->count(),
            'total_user' => $uniqueUsers,
            'total_items_qty' => $totalItemsCount,
            'data' => $data
        ]);
    }

    /**
     * POST /api/klaim-barang/{pengajuan}/item/{item}/klaim
     * Klaim individual item dalam pengajuan (Partial Claim)
     */
    public function klaimItem(Request $request, $pengajuanId, $itemId)
    {
        $actor = $request->user();
        if ($actor->isUser()) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya Admin dan Superadmin yang dapat melakukan klaim barang.'
            ], 403);
        }

        return DB::transaction(function () use ($pengajuanId, $itemId, $actor, $request) {
            $pengajuan = Pengajuan::with(['items.barang', 'user'])
                ->lockForUpdate()
                ->findOrFail($pengajuanId);

            if (!in_array(strtolower($pengajuan->status), ['disetujui', 'approved', 'sebagian_diklaim'])) {
                return response()->json([
                    'success' => false,
                    'message' => "Pengajuan #{$pengajuanId} tidak dapat diklaim karena status saat ini adalah '{$pengajuan->status}'."
                ], 422);
            }

            $item = PengajuanItem::with('barang')
                ->where('pengajuan_id', $pengajuan->id)
                ->where('id', $itemId)
                ->lockForUpdate()
                ->firstOrFail();

            if ($item->is_claimed) {
                return response()->json([
                    'success' => false,
                    'message' => "Barang " . ($item->barang?->nama ?? "ini") . " sudah diklaim sebelumnya."
                ], 422);
            }

            $qty = $item->jumlah_disetujui !== null
                ? (int)$item->jumlah_disetujui
                : (int)$item->jumlah_diajukan;

            if ($qty <= 0) {
                return response()->json([
                    'success' => false,
                    'message' => "Jumlah barang yang disetujui adalah 0, tidak dapat diklaim."
                ], 422);
            }

            // Update atau buat StockOpname user pemohon (dengan row lock)
            $stockOpname = StockOpname::where('user_id', $pengajuan->user_id)
                ->where('barang_id', $item->barang_id)
                ->lockForUpdate()
                ->first();

            if ($stockOpname) {
                $stokAwal = $stockOpname->hasil_verifikasi !== null
                    ? (int)$stockOpname->hasil_verifikasi
                    : (int)$stockOpname->stok_fisik;

                $stokFisikBaru = (int)$stockOpname->stok_fisik + $qty;
                $hasilVerifikasiBaru = $stockOpname->hasil_verifikasi !== null
                    ? (int)$stockOpname->hasil_verifikasi + $qty
                    : $stokFisikBaru;

                $stockOpname->update([
                    'stok_fisik'       => $stokFisikBaru,
                    'hasil_verifikasi' => $hasilVerifikasiBaru,
                    'selisih'          => $hasilVerifikasiBaru - (int)$stockOpname->stok_sistem,
                ]);

                $stokAkhir = $hasilVerifikasiBaru;
            } else {
                $barang = $item->barang;
                $stokSistem = $barang ? (int)$barang->stok : 0;
                $stokAwal = 0;
                $stokAkhir = $qty;

                $stockOpname = StockOpname::create([
                    'barang_id'        => $item->barang_id,
                    'user_id'          => $pengajuan->user_id,
                    'unit'             => $pengajuan->unit,
                    'stok_sistem'      => $stokSistem,
                    'stok_fisik'       => $qty,
                    'satuan'           => $barang ? ($barang->satuan ?? '') : '',
                    'hasil_verifikasi' => $qty,
                    'selisih'          => $qty - $stokSistem,
                    'status'           => 'approved',
                    'approved_by'      => $actor->id,
                    'approved_at'      => now(),
                ]);
            }

            // Tandai item telah diklaim
            $item->update([
                'is_claimed' => true,
                'claimed_at' => now(),
                'claimed_by' => $actor->id,
                'jumlah_diambil_kumulatif' => $qty,
            ]);

            // Cek apakah semua item di pengajuan ini sudah diklaim
            $unclaimedCount = PengajuanItem::where('pengajuan_id', $pengajuan->id)
                ->where('is_claimed', false)
                ->count();

            $allClaimed = ($unclaimedCount === 0);

            if ($allClaimed) {
                $pengajuan->update(['status' => 'selesai']);
            } else {
                $pengajuan->update(['status' => 'sebagian_diklaim']);
            }

            $namaBarang = $item->barang?->nama ?? "Barang #{$item->barang_id}";
            $satuanBarang = $item->barang?->satuan ?? "Pcs";

            // Kirim notifikasi ke user
            if ($allClaimed) {
                Notification::create([
                    'user_id'      => $pengajuan->user_id,
                    'title'        => 'Seluruh Barang Pengajuan Telah Diklaim & Selesai',
                    'message'      => "Seluruh item pada Pengajuan ATK #{$pengajuan->id} ({$pengajuan->tahun_akademik}) telah berhasil diklaim dan ditambahkan ke stok opname Anda.",
                    'pengajuan_id' => $pengajuan->id,
                    'is_read'      => false,
                ]);
            } else {
                Notification::create([
                    'user_id'      => $pengajuan->user_id,
                    'title'        => 'Item Barang Pengajuan Telah Diklaim',
                    'message'      => "Barang {$namaBarang} (+{$qty} {$satuanBarang}) dari Pengajuan #{$pengajuan->id} telah diklaim dan ditambahkan ke stok opname Anda.",
                    'pengajuan_id' => $pengajuan->id,
                    'is_read'      => false,
                ]);
            }

            // Log aktivitas admin
            $actorRole = $actor->isSuperAdmin() ? 'Super Admin' : 'Admin';
            DB::table('admin_activity_logs')->insert([
                'user_id'     => $actor->id,
                'action'      => 'klaim_item_pengajuan',
                'description' => "{$actorRole} memproses klaim item {$namaBarang} ({$qty} {$satuanBarang}) untuk Pengajuan #{$pengajuan->id} milik {$pengajuan->nama_pemohon} ({$pengajuan->unit})",
                'details'     => json_encode([
                    'pengajuan_id' => $pengajuan->id,
                    'item_id'      => $item->id,
                    'barang'       => $namaBarang,
                    'qty_klaim'    => $qty,
                    'stok_awal'    => $stokAwal,
                    'stok_akhir'   => $stokAkhir,
                    'all_claimed'  => $allClaimed,
                ]),
                'ip_address'  => $request->ip(),
                'created_at'  => now(),
                'updated_at'  => now(),
            ]);

            return response()->json([
                'success'        => true,
                'message'        => "Barang \"{$namaBarang}\" (+{$qty} {$satuanBarang}) berhasil diklaim ke stok user.",
                'is_all_claimed' => $allClaimed,
                'item_id'        => $item->id,
                'stok_awal'      => $stokAwal,
                'stok_akhir'     => $stokAkhir,
                'pengajuan_id'   => $pengajuan->id,
                'new_status'     => $allClaimed ? 'selesai' : 'sebagian_diklaim',
            ]);
        });
    }

    /**
     * POST /api/klaim-barang/{id}/klaim
     * Memproses klaim barang:
     * - Jika request menyertakan 'item_id', proses individual klaim item tersebut
     * - Jika tidak, proses seluruh item yang belum diklaim sekaligus
     */
    public function klaim(Request $request, $id)
    {
        if ($request->filled('item_id')) {
            return $this->klaimItem($request, $id, $request->item_id);
        }

        $actor = $request->user();
        if ($actor->isUser()) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya Admin dan Superadmin yang dapat melakukan klaim barang.'
            ], 403);
        }

        return DB::transaction(function () use ($id, $actor, $request) {
            $pengajuan = Pengajuan::with(['items.barang', 'user'])
                ->lockForUpdate()
                ->findOrFail($id);

            if (!in_array(strtolower($pengajuan->status), ['disetujui', 'approved', 'sebagian_diklaim'])) {
                return response()->json([
                    'success' => false,
                    'message' => "Pengajuan #{$id} tidak dapat diklaim karena status saat ini adalah '{$pengajuan->status}'."
                ], 422);
            }

            $userPemohon = $pengajuan->user;
            $claimedItems = [];

            foreach ($pengajuan->items as $item) {
                if ($item->is_claimed) {
                    continue; // Lewati item yang sudah diklaim
                }

                $qty = $item->jumlah_disetujui !== null
                    ? (int)$item->jumlah_disetujui
                    : (int)$item->jumlah_diajukan;

                if ($qty <= 0) {
                    $item->update([
                        'is_claimed' => true,
                        'claimed_at' => now(),
                        'claimed_by' => $actor->id,
                    ]);
                    continue;
                }

                $stockOpname = StockOpname::where('user_id', $pengajuan->user_id)
                    ->where('barang_id', $item->barang_id)
                    ->lockForUpdate()
                    ->first();

                if ($stockOpname) {
                    $stokAwal = $stockOpname->hasil_verifikasi !== null
                        ? (int)$stockOpname->hasil_verifikasi
                        : (int)$stockOpname->stok_fisik;

                    $stokFisikBaru = (int)$stockOpname->stok_fisik + $qty;
                    $hasilVerifikasiBaru = $stockOpname->hasil_verifikasi !== null
                        ? (int)$stockOpname->hasil_verifikasi + $qty
                        : $stokFisikBaru;

                    $stockOpname->update([
                        'stok_fisik'       => $stokFisikBaru,
                        'hasil_verifikasi' => $hasilVerifikasiBaru,
                        'selisih'          => $hasilVerifikasiBaru - (int)$stockOpname->stok_sistem,
                    ]);

                    $stokAkhir = $hasilVerifikasiBaru;
                } else {
                    $barang = $item->barang;
                    $stokSistem = $barang ? (int)$barang->stok : 0;
                    $stokAwal = 0;
                    $stokAkhir = $qty;

                    $stockOpname = StockOpname::create([
                        'barang_id'        => $item->barang_id,
                        'user_id'          => $pengajuan->user_id,
                        'unit'             => $pengajuan->unit,
                        'stok_sistem'      => $stokSistem,
                        'stok_fisik'       => $qty,
                        'satuan'           => $barang ? ($barang->satuan ?? '') : '',
                        'hasil_verifikasi' => $qty,
                        'selisih'          => $qty - $stokSistem,
                        'status'           => 'approved',
                        'approved_by'      => $actor->id,
                        'approved_at'      => now(),
                    ]);
                }

                $item->update([
                    'is_claimed' => true,
                    'claimed_at' => now(),
                    'claimed_by' => $actor->id,
                    'jumlah_diambil_kumulatif' => $qty,
                ]);

                $claimedItems[] = [
                    'barang_id'   => $item->barang_id,
                    'nama_barang' => $item->barang?->nama ?? "Barang #{$item->barang_id}",
                    'qty_klaim'   => $qty,
                    'stok_awal'   => $stokAwal,
                    'stok_akhir'  => $stokAkhir,
                ];
            }

            // Ubah status pengajuan menjadi 'selesai'
            $pengajuan->update([
                'status' => 'selesai',
            ]);

            // Kirim notifikasi ke user pemohon
            Notification::create([
                'user_id'      => $pengajuan->user_id,
                'title'        => 'Seluruh Barang Pengajuan Telah Diklaim & Diterima',
                'message'      => "Pengajuan ATK #{$pengajuan->id} ({$pengajuan->tahun_akademik}) telah diproses klaim. Jumlah barang yang disetujui telah otomatis ditambahkan ke Sisa Stok Opname Anda.",
                'pengajuan_id' => $pengajuan->id,
                'is_read'      => false,
            ]);

            // Catat log aktivitas admin
            $actorRole = $actor->isSuperAdmin() ? 'Super Admin' : 'Admin';
            DB::table('admin_activity_logs')->insert([
                'user_id'     => $actor->id,
                'action'      => 'klaim_barang_user',
                'description' => "{$actorRole} memproses klaim seluruh barang Pengajuan #{$pengajuan->id} milik {$pengajuan->nama_pemohon} ({$pengajuan->unit})",
                'details'     => json_encode([
                    'pengajuan_id'  => $pengajuan->id,
                    'pemohon'       => $pengajuan->nama_pemohon,
                    'unit'          => $pengajuan->unit,
                    'items_claimed' => $claimedItems,
                ]),
                'ip_address'  => $request->ip(),
                'created_at'  => now(),
                'updated_at'  => now(),
            ]);

            return response()->json([
                'success'       => true,
                'message'       => "Klaim barang pengajuan #{$pengajuan->id} berhasil diproses. Sisa stok opname user telah bertambah dan status menjadi Selesai.",
                'pengajuan'     => $pengajuan->fresh(['items.barang', 'user']),
                'claimed_items' => $claimedItems,
            ]);
        });
    }
}
