<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Barang;
use App\Models\StockOpname;
use App\Models\PengajuanItem;
use App\Models\Option;
use App\Models\User;
use App\Exports\MonitoringStokRealExport;
use Illuminate\Http\Request;
use Maatwebsite\Excel\Facades\Excel;
use Carbon\Carbon;

class MonitoringStokRealController extends Controller
{
    /**
     * Mengambil daftar master unit/fakultas yang tersedia di sistem
     */
    protected function getAvailableUnits(): array
    {
        $fromOptions = Option::where('type', 'unit')->pluck('value')->toArray();
        $fromUsers = User::whereNotNull('unit')->pluck('unit')->toArray();
        $fromSO = StockOpname::whereNotNull('unit')->pluck('unit')->toArray();

        $allUnits = array_unique(array_filter(array_merge($fromOptions, $fromUsers, $fromSO)));
        sort($allUnits);
        return array_values($allUnits);
    }

    /**
     * Membangun dataset teragregasi stok opname real per unit & barang
     */
    protected function buildDataset(Request $request): array
    {
        $allUnits = $this->getAvailableUnits();

        // Filter unit jika disediakan
        $selectedUnit = $request->query('unit', 'all');
        $targetUnits = $allUnits;
        if ($selectedUnit !== 'all' && !empty($selectedUnit)) {
            $targetUnits = in_array($selectedUnit, $allUnits) ? [$selectedUnit] : [$selectedUnit];
        }

        // Ambil master barang
        $barangsQuery = Barang::orderBy('nama', 'asc');
        $barangs = $barangsQuery->get();

        // Preload StockOpname per unit
        $stockOpnames = StockOpname::whereIn('unit', $targetUnits)
            ->with(['barang', 'user'])
            ->orderBy('updated_at', 'desc')
            ->get();

        // Group SO by unit_barangId
        $soMap = [];
        $unitsWithSO = [];
        foreach ($stockOpnames as $so) {
            $key = $so->unit . '_' . $so->barang_id;
            if (!isset($soMap[$key])) {
                $soMap[$key] = $so;
            }
            $unitsWithSO[$so->unit] = true;
        }

        // Preload claimed pengajuan items per unit
        $claimedItems = PengajuanItem::where('is_claimed', true)
            ->whereHas('pengajuan', function ($q) use ($targetUnits) {
                $q->whereIn('unit', $targetUnits);
            })
            ->with(['pengajuan.user', 'claimedBy'])
            ->orderBy('claimed_at', 'desc')
            ->get();

        $claimsMap = [];
        foreach ($claimedItems as $ci) {
            $unit = $ci->pengajuan?->unit;
            if (!$unit) continue;
            $key = $unit . '_' . $ci->barang_id;
            if (!isset($claimsMap[$key])) {
                $claimsMap[$key] = [];
            }
            $claimsMap[$key][] = $ci;
        }

        // Filter parameters
        $search = strtolower(trim($request->query('search', '')));
        $kategoriFilter = strtolower(trim($request->query('kategori', 'all')));
        $kondisiFilter = strtolower(trim($request->query('kondisi_stok', 'all'))); // 'all' | 'kosong' | 'kritis' | 'aman'
        $statusOpnameFilter = strtolower(trim($request->query('status_opname', 'all'))); // 'all' | 'sudah' | 'belum'

        $allItems = [];
        $dataPerUnit = [];
        $unitSummaries = [];
        $barangAggregatesMap = [];

        // Inisialisasi unit summaries
        foreach ($allUnits as $uName) {
            $unitSummaries[$uName] = [
                'unit' => $uName,
                'status_opname' => isset($unitsWithSO[$uName]) ? 'Sudah Opname' : 'Belum Opname',
                'total_items' => 0,
                'total_stok_awal' => 0,
                'total_stok_klaim' => 0,
                'total_stok_real' => 0,
                'total_kosong' => 0,
                'total_kritis' => 0,
                'total_aman' => 0,
                'terakhir_diperbarui' => null,
            ];
        }

        foreach ($targetUnits as $uName) {
            $unitItems = [];

            foreach ($barangs as $barang) {
                $key = $uName . '_' . $barang->id;
                $so = $soMap[$key] ?? null;
                $claims = $claimsMap[$key] ?? [];

                // Hitung total stok klaim
                $stokKlaim = 0;
                $claimHistory = [];
                foreach ($claims as $c) {
                    $qty = $c->jumlah_disetujui !== null ? (int)$c->jumlah_disetujui : (int)$c->jumlah_diajukan;
                    $stokKlaim += $qty;

                    $claimHistory[] = [
                        'id' => $c->id,
                        'pengajuan_id' => $c->pengajuan_id,
                        'tahun_akademik' => $c->pengajuan?->tahun_akademik ?? '-',
                        'pemohon' => $c->pengajuan?->nama_pemohon ?? ($c->pengajuan?->user?->name ?? '-'),
                        'qty_klaim' => $qty,
                        'satuan' => $barang->satuan ?? 'Pcs',
                        'claimed_at' => $c->claimed_at ? Carbon::parse($c->claimed_at)->format('d M Y H:i') : '-',
                        'claimed_by_name' => $c->claimedBy?->name ?? 'Admin',
                        'approved_at' => $c->pengajuan?->approved_at ? Carbon::parse($c->pengajuan->approved_at)->format('d M Y H:i') : '-',
                        'status_pengajuan' => $c->pengajuan?->status ?? 'selesai',
                    ];
                }

                // Hitung stok opname awal & total stok real
                if ($so) {
                    $currentStok = $so->hasil_verifikasi !== null ? (int)$so->hasil_verifikasi : (int)$so->stok_fisik;
                    $stokOpnameAwal = max(0, $currentStok - $stokKlaim);
                    $totalStokReal = $currentStok;
                    $statusOpname = 'Sudah Opname';
                    $terakhirDiperbarui = $so->updated_at ? Carbon::parse($so->updated_at)->format('d M Y H:i') : null;
                    $satuan = $so->satuan ?: ($barang->satuan ?: 'Pcs');
                } else {
                    $stokOpnameAwal = 0;
                    $totalStokReal = $stokKlaim;
                    $statusOpname = 'Belum Opname';
                    $satuan = $barang->satuan ?: 'Pcs';
                    $latestClaim = !empty($claims) ? $claims[0]->claimed_at : null;
                    $terakhirDiperbarui = $latestClaim ? Carbon::parse($latestClaim)->format('d M Y H:i') : null;
                }

                // Kondisi stok
                if ($totalStokReal === 0) {
                    $kondisiStok = 'kosong';
                    $kondisiLabel = 'Stok Kosong';
                } elseif ($totalStokReal <= 5) {
                    $kondisiStok = 'kritis';
                    $kondisiLabel = 'Stok Kritis (<= 5)';
                } else {
                    $kondisiStok = 'aman';
                    $kondisiLabel = 'Stok Aman';
                }

                // Update summary per unit
                if (isset($unitSummaries[$uName])) {
                    $unitSummaries[$uName]['total_items']++;
                    $unitSummaries[$uName]['total_stok_awal'] += $stokOpnameAwal;
                    $unitSummaries[$uName]['total_stok_klaim'] += $stokKlaim;
                    $unitSummaries[$uName]['total_stok_real'] += $totalStokReal;
                    if ($kondisiStok === 'kosong') {
                        $unitSummaries[$uName]['total_kosong']++;
                    } elseif ($kondisiStok === 'kritis') {
                        $unitSummaries[$uName]['total_kritis']++;
                    } else {
                        $unitSummaries[$uName]['total_aman']++;
                    }
                    if ($terakhirDiperbarui && (!$unitSummaries[$uName]['terakhir_diperbarui'] || $terakhirDiperbarui > $unitSummaries[$uName]['terakhir_diperbarui'])) {
                        $unitSummaries[$uName]['terakhir_diperbarui'] = $terakhirDiperbarui;
                    }
                }

                // Update agregat per barang
                if (!isset($barangAggregatesMap[$barang->id])) {
                    $barangAggregatesMap[$barang->id] = [
                        'id' => $barang->id,
                        'kode' => $barang->kode,
                        'nama' => $barang->nama,
                        'satuan' => $barang->satuan ?? 'Pcs',
                        'stok_awal' => 0,
                        'stok_klaim' => 0,
                        'total_stok_real' => 0,
                        'unit_kosong_count' => 0,
                        'unit_kritis_count' => 0,
                    ];
                }
                $barangAggregatesMap[$barang->id]['stok_awal'] += $stokOpnameAwal;
                $barangAggregatesMap[$barang->id]['stok_klaim'] += $stokKlaim;
                $barangAggregatesMap[$barang->id]['total_stok_real'] += $totalStokReal;
                if ($kondisiStok === 'kosong') {
                    $barangAggregatesMap[$barang->id]['unit_kosong_count']++;
                } elseif ($kondisiStok === 'kritis') {
                    $barangAggregatesMap[$barang->id]['unit_kritis_count']++;
                }

                $rowItem = [
                    'unit' => $uName,
                    'barang_id' => $barang->id,
                    'kode_barang' => $barang->kode,
                    'nama_barang' => $barang->nama,
                    'satuan' => $satuan,
                    'stok_opname_awal' => $stokOpnameAwal,
                    'stok_masuk_klaim' => $stokKlaim,
                    'total_stok_real' => $totalStokReal,
                    'status_stok' => $kondisiStok,
                    'status_label' => $kondisiLabel,
                    'status_opname' => $statusOpname,
                    'terakhir_diperbarui' => $terakhirDiperbarui,
                    'has_claims' => !empty($claimHistory),
                    'claim_count' => count($claimHistory),
                    'claim_history' => $claimHistory,
                ];

                // Evaluasi filter
                $match = true;

                // Filter search
                if (!empty($search)) {
                    $inNama = str_contains(strtolower($barang->nama), $search);
                    $inKode = str_contains(strtolower($barang->kode), $search);
                    $inUnit = str_contains(strtolower($uName), $search);
                    if (!$inNama && !$inKode && !$inUnit) {
                        $match = false;
                    }
                }

                // Filter kategori/satuan
                if ($match && $kategoriFilter !== 'all' && !empty($kategoriFilter)) {
                    $itemSatuan = strtolower($satuan);
                    if ($itemSatuan !== $kategoriFilter) {
                        $match = false;
                    }
                }

                // Filter kondisi stok
                if ($match && $kondisiFilter !== 'all' && !empty($kondisiFilter)) {
                    if ($kondisiStok !== $kondisiFilter) {
                        $match = false;
                    }
                }

                // Filter status opname
                if ($match && $statusOpnameFilter !== 'all' && !empty($statusOpnameFilter)) {
                    if ($statusOpnameFilter === 'sudah' && $statusOpname !== 'Sudah Opname') {
                        $match = false;
                    } elseif ($statusOpnameFilter === 'belum' && $statusOpname !== 'Belum Opname') {
                        $match = false;
                    }
                }

                if ($match) {
                    $unitItems[] = $rowItem;
                    $allItems[] = $rowItem;
                }
            }

            if (!empty($unitItems)) {
                $dataPerUnit[$uName] = $unitItems;
            }
        }

        // Summary Cards
        $distinctUnitsWithSO = count(array_filter($unitSummaries, fn($u) => $u['status_opname'] === 'Sudah Opname'));
        $distinctUnitsWithoutSO = count($allUnits) - $distinctUnitsWithSO;

        $totalKosongCount = count(array_filter($allItems, fn($i) => $i['status_stok'] === 'kosong'));
        $totalKritisCount = count(array_filter($allItems, fn($i) => $i['status_stok'] === 'kritis'));
        $totalAmanCount = count(array_filter($allItems, fn($i) => $i['status_stok'] === 'aman'));

        $summary = [
            'total_items_terdata' => count($allItems),
            'total_units' => count($allUnits),
            'units_sudah_opname' => $distinctUnitsWithSO,
            'units_belum_opname' => $distinctUnitsWithoutSO,
            'total_barang_kosong' => $totalKosongCount,
            'total_barang_kritis' => $totalKritisCount,
            'total_barang_aman' => $totalAmanCount,
            'total_stok_real_kumulatif' => array_sum(array_column($allItems, 'total_stok_real')),
            'total_stok_klaim_kumulatif' => array_sum(array_column($allItems, 'stok_masuk_klaim')),
        ];

        // Unique categories/satuan untuk dropdown
        $availableCategories = Barang::whereNotNull('satuan')
            ->pluck('satuan')
            ->unique()
            ->filter()
            ->sort()
            ->values()
            ->all();

        return [
            'items' => $allItems,
            'data_per_unit' => $dataPerUnit,
            'unit_summaries' => array_values($unitSummaries),
            'barang_aggregates' => array_values($barangAggregatesMap),
            'summary' => $summary,
            'available_units' => $allUnits,
            'available_categories' => $availableCategories,
            'selected_unit' => $selectedUnit,
        ];
    }

    /**
     * GET /api/monitoring-stok-real
     */
    public function index(Request $request)
    {
        $user = $request->user();
        if ($user->isUser()) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya Admin dan Superadmin yang berhak mengakses monitoring stok real.'
            ], 403);
        }

        $dataset = $this->buildDataset($request);

        return response()->json([
            'success' => true,
            'data' => $dataset['items'],
            'data_per_unit' => $dataset['data_per_unit'],
            'summary' => $dataset['summary'],
            'unit_summaries' => $dataset['unit_summaries'],
            'available_units' => $dataset['available_units'],
            'available_categories' => $dataset['available_categories'],
            'selected_unit' => $dataset['selected_unit'],
        ]);
    }

    /**
     * GET /api/monitoring-stok-real/export
     * Export Excel (.xlsx) dengan Multi-Sheet per Unit & Sheet Master Summary
     */
    public function export(Request $request)
    {
        $user = $request->user();
        if ($user && $user->isUser()) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya Admin dan Superadmin yang berhak mengunduh data monitoring stok real.'
            ], 403);
        }

        $dataset = $this->buildDataset($request);
        $selectedUnit = $request->query('unit', 'all');

        $timestamp = date('Ymd_His');
        if ($selectedUnit !== 'all' && !empty($selectedUnit)) {
            $sanitized = preg_replace('/[^a-zA-Z0-9_-]/', '_', $selectedUnit);
            $filename = "Laporan_Stok_Real_{$sanitized}_{$timestamp}.xlsx";
        } else {
            $filename = "Laporan_Stok_Real_Semua_Unit_MultiSheet_{$timestamp}.xlsx";
        }

        return Excel::download(
            new MonitoringStokRealExport(
                $dataset['data_per_unit'],
                $dataset['unit_summaries'],
                $dataset['barang_aggregates'],
                $selectedUnit !== 'all' ? $selectedUnit : null
            ),
            $filename
        );
    }
}
