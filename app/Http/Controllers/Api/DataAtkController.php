<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PengajuanItem;
use App\Models\Pengajuan;
use App\Models\Barang;
use App\Models\Option;
use App\Models\User;
use Illuminate\Http\Request;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;

class DataAtkController extends Controller
{
    /**
     * Helper: Menentukan kategori barang ATK berdasarkan nama dan satuan
     */
    protected function determineCategory(string $nama, ?string $satuan = null): string
    {
        $n = strtolower($nama);
        if (str_contains($n, 'kertas') || str_contains($n, 'hvs') || str_contains($n, 'buku') || str_contains($n, 'amplop') || str_contains($n, 'post it') || str_contains($n, 'sidu') || str_contains($n, 'paper')) {
            return 'Kertas & Percetakan';
        }
        if (str_contains($n, 'pulpen') || str_contains($n, 'pen') || str_contains($n, 'pensil') || str_contains($n, 'spidol') || str_contains($n, 'highlighter') || str_contains($n, 'stabilo') || str_contains($n, 'marker') || str_contains($n, 'toko') || str_contains($n, 'pilot') || str_contains($n, 'snow') || str_contains($n, 'faster')) {
            return 'Alat Tulis';
        }
        if (str_contains($n, 'ordner') || str_contains($n, 'map') || str_contains($n, 'binder') || str_contains($n, 'folder') || str_contains($n, 'bantex') || str_contains($n, 'snelhecter') || str_contains($n, 'stopmap') || str_contains($n, 'business file')) {
            return 'Pengarsipan & Dokumen';
        }
        if (str_contains($n, 'tinta') || str_contains($n, 'toner') || str_contains($n, 'cartridge') || str_contains($n, 'pita') || str_contains($n, 'epson') || str_contains($n, 'canon') || str_contains($n, 'hp')) {
            return 'Tinta & Percetakan';
        }
        if (str_contains($n, 'lem') || str_contains($n, 'lakban') || str_contains($n, 'solasi') || str_contains($n, 'tape') || str_contains($n, 'double tape') || str_contains($n, 'gunting') || str_contains($n, 'cutter') || str_contains($n, 'stapler') || str_contains($n, 'klip') || str_contains($n, 'trigonal') || str_contains($n, 'paper clip') || str_contains($n, 'perforator') || str_contains($n, 'pemotong') || str_contains($n, 'penggaris') || str_contains($n, 'tipex') || str_contains($n, 'correction')) {
            return 'Perlengkapan Meja & Perekat';
        }
        return 'Alat Tulis Kantor (ATK)';
    }

    /**
     * Mengambil daftar master unit/fakultas yang tersedia di sistem
     */
    protected function getAvailableUnits(): array
    {
        $fromOptions = Option::where('type', 'unit')->pluck('value')->toArray();
        $fromUsers = User::whereNotNull('unit')->pluck('unit')->toArray();
        $fromPengajuans = Pengajuan::whereNotNull('unit')->pluck('unit')->toArray();

        $allUnits = array_unique(array_filter(array_merge($fromOptions, $fromUsers, $fromPengajuans)));
        sort($allUnits);
        return array_values($allUnits);
    }

    /**
     * GET /api/data-atk
     * Digunakan oleh User (khusus unitnya) dan Superadmin (seluruh unit atau filter unit)
     */
    public function index(Request $request)
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $isSuperAdminOrAdmin = $user->isSuperAdmin() || $user->isAdmin();
        $unitFilter = $request->query('unit', 'all');
        $search = strtolower(trim($request->query('search', '')));
        $kategoriFilter = $request->query('kategori', 'all');

        // Query pengajuan_items yang sudah berhasil diklaim (is_claimed = true)
        $query = PengajuanItem::where('is_claimed', true)
            ->with(['barang', 'pengajuan.user', 'claimedBy'])
            ->orderBy('claimed_at', 'desc');

        // Jika user biasa: hanya boleh melihat data milik unit dirinya
        if (!$isSuperAdminOrAdmin) {
            $userUnit = $user->unit;
            $userId = $user->id;

            $query->whereHas('pengajuan', function ($q) use ($userId, $userUnit) {
                $q->where(function ($sub) use ($userId, $userUnit) {
                    $sub->where('user_id', $userId);
                    if (!empty($userUnit)) {
                        $sub->orWhere('unit', $userUnit);
                    }
                });
            });
        } else {
            // Superadmin / Admin: filter per unit jika dipilih
            if ($unitFilter !== 'all' && !empty($unitFilter)) {
                $query->whereHas('pengajuan', function ($q) use ($unitFilter) {
                    $q->where('unit', $unitFilter);
                });
            }
        }

        $claimedItems = $query->get();

        // Agregasi barang per (unit + barang_id)
        $aggregatedMap = [];
        $categoriesSet = [];

        foreach ($claimedItems as $item) {
            $barang = $item->barang;
            if (!$barang) continue;

            $unitName = $item->pengajuan?->unit ?: ($user->unit ?: 'Unit Umum');
            $key = $isSuperAdminOrAdmin
                ? ($unitName . '_' . $barang->id)
                : (string)$barang->id;

            $qtyKlaim = $item->jumlah_disetujui !== null ? (int)$item->jumlah_disetujui : (int)$item->jumlah_diajukan;
            $kategori = $this->determineCategory($barang->nama, $barang->satuan);
            $categoriesSet[$kategori] = true;

            $claimedDate = $item->claimed_at ? Carbon::parse($item->claimed_at) : ($item->updated_at ?: now());
            $catatanKlaim = "Pengajuan #{$item->pengajuan_id} ({$item->pengajuan?->tahun_akademik})";
            if (!empty($item->catatan_revisi)) {
                $catatanKlaim .= ' - ' . $item->catatan_revisi;
            }

            if (!isset($aggregatedMap[$key])) {
                $aggregatedMap[$key] = [
                    'id'                        => $barang->id,
                    'barang_id'                 => $barang->id,
                    'kode_barang'               => $barang->kode ?: ('ATK-' . str_pad($barang->id, 3, '0', STR_PAD_LEFT)),
                    'nama_barang'               => $barang->nama,
                    'kategori'                  => $kategori,
                    'satuan'                    => $barang->satuan ?: 'Pcs',
                    'unit'                      => $unitName,
                    'pemohon_terakhir'          => $item->pengajuan?->nama_pemohon ?: ($item->pengajuan?->user?->name ?: '-'),
                    'stok_terverifikasi_klaim'  => 0,
                    'tanggal_klaim_terakhir'    => $claimedDate->toIso8601String(),
                    'tanggal_klaim_format'      => $claimedDate->translatedFormat('d F Y, H:i') . ' WIB',
                    'keterangan'                => $catatanKlaim,
                    'total_transaksi_klaim'     => 0,
                    'riwayat_klaim'             => [],
                ];
            }

            $aggregatedMap[$key]['stok_terverifikasi_klaim'] += $qtyKlaim;
            $aggregatedMap[$key]['total_transaksi_klaim'] += 1;

            // Update tanggal klaim terbaru jika item ini lebih baru
            if ($claimedDate->greaterThan(Carbon::parse($aggregatedMap[$key]['tanggal_klaim_terakhir']))) {
                $aggregatedMap[$key]['tanggal_klaim_terakhir'] = $claimedDate->toIso8601String();
                $aggregatedMap[$key]['tanggal_klaim_format'] = $claimedDate->translatedFormat('d F Y, H:i') . ' WIB';
                $aggregatedMap[$key]['keterangan'] = $catatanKlaim;
                $aggregatedMap[$key]['pemohon_terakhir'] = $item->pengajuan?->nama_pemohon ?: ($item->pengajuan?->user?->name ?: '-');
            }

            $aggregatedMap[$key]['riwayat_klaim'][] = [
                'item_id'         => $item->id,
                'pengajuan_id'    => $item->pengajuan_id,
                'tahun_akademik'  => $item->pengajuan?->tahun_akademik ?? '-',
                'pemohon'         => $item->pengajuan?->nama_pemohon ?? '-',
                'jumlah_klaim'    => $qtyKlaim,
                'claimed_at'      => $claimedDate->format('d/m/Y H:i'),
                'claimed_by_name' => $item->claimedBy?->name ?? 'Admin',
            ];
        }

        $itemsList = array_values($aggregatedMap);

        // Filter pencarian teks & kategori
        if (!empty($search)) {
            $itemsList = array_filter($itemsList, function ($it) use ($search) {
                return str_contains(strtolower($it['nama_barang']), $search)
                    || str_contains(strtolower($it['kode_barang']), $search)
                    || str_contains(strtolower($it['unit']), $search)
                    || str_contains(strtolower($it['kategori']), $search);
            });
            $itemsList = array_values($itemsList);
        }

        if ($kategoriFilter !== 'all' && !empty($kategoriFilter)) {
            $itemsList = array_filter($itemsList, function ($it) use ($kategoriFilter) {
                return strtolower($it['kategori']) === strtolower($kategoriFilter);
            });
            $itemsList = array_values($itemsList);
        }

        // Urutkan berdasarkan nama barang secara default
        usort($itemsList, function ($a, $b) {
            return strcmp(strtolower($a['nama_barang']), strtolower($b['nama_barang']));
        });

        // Hitung metrik summary
        $totalStokKlaim = array_sum(array_column($itemsList, 'stok_terverifikasi_klaim'));
        $uniqueUnitsCount = count(array_unique(array_column($itemsList, 'unit')));

        $availableCategories = array_values(array_unique(array_keys($categoriesSet)));
        sort($availableCategories);

        return response()->json([
            'success'               => true,
            'total_items'           => count($itemsList),
            'total_stok_klaim'      => $totalStokKlaim,
            'total_unit_terdata'    => $uniqueUnitsCount,
            'available_units'       => $this->getAvailableUnits(),
            'available_categories'  => $availableCategories,
            'user_unit'             => $user->unit ?: '-',
            'data'                  => $itemsList,
        ]);
    }

    /**
     * GET /api/data-atk/pdf
     * Unduh Laporan Inventaris Data ATK Real Hasil Klaim dalam format PDF
     */
    public function downloadPdf(Request $request)
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $isSuperAdminOrAdmin = $user->isSuperAdmin() || $user->isAdmin();
        $unitFilter = $request->query('unit', 'all');
        $search = strtolower(trim($request->query('search', '')));
        $kategoriFilter = $request->query('kategori', 'all');

        // Query barang klaim
        $query = PengajuanItem::where('is_claimed', true)
            ->with(['barang', 'pengajuan.user', 'claimedBy'])
            ->orderBy('claimed_at', 'desc');

        $activeUnit = $user->unit ?: 'Universitas YARSI';

        if (!$isSuperAdminOrAdmin) {
            $userId = $user->id;
            $userUnit = $user->unit;
            $query->whereHas('pengajuan', function ($q) use ($userId, $userUnit) {
                $q->where(function ($sub) use ($userId, $userUnit) {
                    $sub->where('user_id', $userId);
                    if (!empty($userUnit)) {
                        $sub->orWhere('unit', $userUnit);
                    }
                });
            });
        } else {
            if ($unitFilter !== 'all' && !empty($unitFilter)) {
                $query->whereHas('pengajuan', function ($q) use ($unitFilter) {
                    $q->where('unit', $unitFilter);
                });
                $activeUnit = $unitFilter;
            } else {
                $activeUnit = 'Seluruh Unit / Fakultas Universitas YARSI';
            }
        }

        $claimedItems = $query->get();

        $aggregatedMap = [];
        foreach ($claimedItems as $item) {
            $barang = $item->barang;
            if (!$barang) continue;

            $unitName = $item->pengajuan?->unit ?: ($user->unit ?: 'Unit Umum');
            $key = $isSuperAdminOrAdmin ? ($unitName . '_' . $barang->id) : (string)$barang->id;
            $qtyKlaim = $item->jumlah_disetujui !== null ? (int)$item->jumlah_disetujui : (int)$item->jumlah_diajukan;
            $kategori = $this->determineCategory($barang->nama, $barang->satuan);
            $claimedDate = $item->claimed_at ? Carbon::parse($item->claimed_at) : ($item->updated_at ?: now());

            $catatanKlaim = "Pengajuan #{$item->pengajuan_id}";
            if (!empty($item->pengajuan?->tahun_akademik)) {
                $catatanKlaim .= " ({$item->pengajuan->tahun_akademik})";
            }

            if (!isset($aggregatedMap[$key])) {
                $aggregatedMap[$key] = [
                    'kode_barang'              => $barang->kode ?: ('ATK-' . str_pad($barang->id, 3, '0', STR_PAD_LEFT)),
                    'nama_barang'              => $barang->nama,
                    'kategori'                 => $kategori,
                    'satuan'                   => $barang->satuan ?: 'Pcs',
                    'unit'                     => $unitName,
                    'stok_terverifikasi_klaim' => 0,
                    'tanggal_klaim_terakhir'   => $claimedDate->toIso8601String(),
                    'tanggal_klaim_format'     => $claimedDate->translatedFormat('d F Y'),
                    'keterangan'               => $catatanKlaim,
                ];
            }

            $aggregatedMap[$key]['stok_terverifikasi_klaim'] += $qtyKlaim;

            if ($claimedDate->greaterThan(Carbon::parse($aggregatedMap[$key]['tanggal_klaim_terakhir']))) {
                $aggregatedMap[$key]['tanggal_klaim_terakhir'] = $claimedDate->toIso8601String();
                $aggregatedMap[$key]['tanggal_klaim_format'] = $claimedDate->translatedFormat('d F Y');
                $aggregatedMap[$key]['keterangan'] = $catatanKlaim;
            }
        }

        $itemsList = array_values($aggregatedMap);

        if (!empty($search)) {
            $itemsList = array_filter($itemsList, function ($it) use ($search) {
                return str_contains(strtolower($it['nama_barang']), $search)
                    || str_contains(strtolower($it['kode_barang']), $search)
                    || str_contains(strtolower($it['unit']), $search)
                    || str_contains(strtolower($it['kategori']), $search);
            });
            $itemsList = array_values($itemsList);
        }

        if ($kategoriFilter !== 'all' && !empty($kategoriFilter)) {
            $itemsList = array_filter($itemsList, function ($it) use ($kategoriFilter) {
                return strtolower($it['kategori']) === strtolower($kategoriFilter);
            });
            $itemsList = array_values($itemsList);
        }

        usort($itemsList, function ($a, $b) {
            return strcmp(strtolower($a['nama_barang']), strtolower($b['nama_barang']));
        });

        $totalKuantitas = array_sum(array_column($itemsList, 'stok_terverifikasi_klaim'));
        $tanggalCetak = Carbon::now('Asia/Jakarta')->translatedFormat('d F Y, H:i') . ' WIB';

        $data = [
            'unit'            => $activeUnit,
            'items'           => $itemsList,
            'total_items'     => count($itemsList),
            'total_kuantitas' => $totalKuantitas,
            'tanggal_cetak'   => $tanggalCetak,
            'user'            => $user,
            'is_superadmin'   => $isSuperAdminOrAdmin,
        ];

        $pdf = Pdf::loadView('pdf.data_atk_user', $data)->setPaper('a4', 'portrait');

        $sanitizedUnit = preg_replace('/[^a-zA-Z0-9_-]/', '_', $activeUnit);
        $filename = "Laporan_Data_ATK_{$sanitizedUnit}_" . date('Ymd_His') . ".pdf";

        return $pdf->download($filename);
    }
}

