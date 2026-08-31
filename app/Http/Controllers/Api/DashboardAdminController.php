<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use App\Models\Barang;
use App\Models\Pengajuan;
use App\Models\StockOpname;
use App\Models\SupportTicket;

class DashboardAdminController extends Controller
{
    /**
     * GET /api/admin/dashboard-summary
     * Menyediakan data metrik, antrean verifikasi pengajuan, dan informasi penting untuk Admin ATK.
     */
    public function summary(Request $request)
    {
        $user = $request->user();

        // 1. STATISTIK PENGAJUAN
        $totalPengajuan = Pengajuan::count();
        $pendingVerification = Pengajuan::where('status', 'diajukan')->count();
        $diverifikasiAdmin = Pengajuan::where('status', 'diverifikasi_admin')->count();
        $disetujui = Pengajuan::where('status', 'disetujui')->count();
        $ditolak = Pengajuan::whereIn('status', ['ditolak', 'ditolak_admin'])->count();

        // 2. STATISTIK BARANG ATK
        $totalBarang = Barang::count();
        $lowStockBarang = Barang::where('stok', '<=', 10)->count();
        $totalStokFisik = Barang::sum('stok');

        // 3. STATISTIK USULAN BARANG
        $totalUsulanBarang = 0;
        try {
            $totalUsulanBarang = DB::table('barang_usulan')->count();
        } catch (\Exception $e) {
            $totalUsulanBarang = 0;
        }

        // 4. STATISTIK STOCK OPNAME & SUPPORT TICKETS
        $pendingStockOpname = 0;
        try {
            $pendingStockOpname = StockOpname::whereIn('status', ['pending', 'draft', 'diajukan'])->count();
        } catch (\Exception $e) {
            $pendingStockOpname = 0;
        }

        $openTickets = 0;
        try {
            $openTickets = SupportTicket::whereIn('status', ['open', 'in_progress', 'pending'])->count();
        } catch (\Exception $e) {
            $openTickets = 0;
        }

        // 5. ANTREAN PENGAJUAN MENUNGGU VERIFIKASI (TOP 5)
        $pendingVerifications = Pengajuan::with(['items.barang', 'user'])
            ->where('status', 'diajukan')
            ->orderBy('created_at', 'desc')
            ->take(5)
            ->get()
            ->map(function ($p) {
                return [
                    'id'             => $p->id,
                    'tahun_akademik' => $p->tahun_akademik,
                    'nama_pemohon'   => $p->nama_pemohon,
                    'unit'           => $p->unit,
                    'jabatan'        => $p->jabatan,
                    'total_nilai'    => $p->total_nilai,
                    'total_items'    => $p->items->count(),
                    'created_at'     => $p->created_at ? $p->created_at->translatedFormat('d M Y, H:i') : '-',
                ];
            });

        // 6. USULAN BARANG TERBARU
        $recentUsulan = [];
        try {
            $recentUsulan = DB::table('barang_usulan')
                ->leftJoin('users', 'barang_usulan.user_id', '=', 'users.id')
                ->select('barang_usulan.*', 'users.name as user_name', 'users.unit as user_unit')
                ->orderBy('barang_usulan.created_at', 'desc')
                ->take(5)
                ->get()
                ->map(function ($u) {
                    return [
                        'id'          => $u->id,
                        'nama_barang' => $u->nama_barang,
                        'user_name'   => $u->user_name ?? 'User',
                        'user_unit'   => $u->user_unit ?? '-',
                        'created_at'  => $u->created_at ? Carbon::parse($u->created_at)->diffForHumans() : '-',
                    ];
                });
        } catch (\Exception $e) {
            $recentUsulan = [];
        }

        // 7. BARANG STOK MENIPIS / KRITIS (TOP 5)
        $lowStockItems = Barang::where('stok', '<=', 10)
            ->orderBy('stok', 'asc')
            ->take(5)
            ->get()
            ->map(function ($b) {
                return [
                    'id'     => $b->id,
                    'nama'   => $b->nama,
                    'kode'   => $b->kode,
                    'stok'   => $b->stok,
                    'satuan' => $b->satuan ?? 'pcs',
                ];
            });

        return response()->json([
            'success' => true,
            'data'    => [
                'metrics' => [
                    'pending_verification' => $pendingVerification,
                    'total_pengajuan'      => $totalPengajuan,
                    'diverifikasi_admin'   => $diverifikasiAdmin,
                    'disetujui'            => $disetujui,
                    'ditolak'              => $ditolak,
                    'total_barang'         => $totalBarang,
                    'low_stock_barang'     => $lowStockBarang,
                    'total_stok_fisik'     => $totalStokFisik,
                    'total_usulan_barang'  => $totalUsulanBarang,
                    'pending_stock_opname' => $pendingStockOpname,
                    'open_tickets'         => $openTickets,
                ],
                'pending_verifications' => $pendingVerifications,
                'recent_usulan'         => $recentUsulan,
                'low_stock_items'       => $lowStockItems,
            ]
        ], 200);
    }
}
