<?php

namespace App\Http\Controllers\Api\Superadmin;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use App\Models\User;
use App\Models\Barang;
use App\Models\Pengajuan;
use App\Models\StockOpname;
use App\Models\Periode;
use App\Models\SupportTicket;

class DashboardSuperadminController extends Controller
{
    /**
     * GET /api/superadmin/dashboard-summary
     * Menyediakan data agregat dan statistik eksekutif lengkap untuk Dashboard Super Admin.
     */
    public function summary(Request $request)
    {
        $now = Carbon::now('Asia/Jakarta');

        // 1. STATISTIK PENGAJUAN
        $totalPengajuan = Pengajuan::count();
        $pendingApproval = Pengajuan::where('status', 'diverifikasi_admin')->count();
        $disetujui = Pengajuan::where('status', 'disetujui')->count();
        $diajukan = Pengajuan::where('status', 'diajukan')->count();
        $ditolak = Pengajuan::whereIn('status', ['ditolak', 'ditolak_admin'])->count();
        $totalNominalDisetujui = Pengajuan::where('status', 'disetujui')->sum('total_nilai');

        // 2. STATISTIK USER
        $totalUsers = User::count();
        $superadminCount = User::where('role_id', 1)->count();
        $adminCount = User::where('role_id', 2)->count();
        $userCount = User::where('role_id', 3)->count();

        // 3. STATISTIK BARANG ATK
        $totalBarang = Barang::count();
        $lowStockBarang = Barang::where('stok', '<=', 10)->count();
        $totalStokFisik = Barang::sum('stok');

        // 4. STATISTIK TIKET SUPPORT & STOCK OPNAME
        $openTickets = 0;
        try {
            $openTickets = SupportTicket::whereIn('status', ['open', 'in_progress', 'pending'])->count();
        } catch (\Exception $e) {
            $openTickets = 0;
        }

        $totalStockOpname = 0;
        try {
            $totalStockOpname = StockOpname::count();
        } catch (\Exception $e) {
            $totalStockOpname = 0;
        }

        // 5. STATUS PERIODE AKTIF
        $periodePengajuan = Periode::where('jenis_periode', 'Periode Pengajuan')
            ->orderBy('id', 'desc')
            ->first();

        $periodeStockOpname = Periode::where('jenis_periode', 'Periode Stock Opname')
            ->orderBy('id', 'desc')
            ->first();

        $formatPeriode = function ($p) use ($now) {
            if (!$p) return null;
            $mulai = Carbon::parse($p->mulai, 'Asia/Jakarta');
            $selesai = Carbon::parse($p->selesai, 'Asia/Jakarta');
            $isOpen = $now->between($mulai, $selesai);

            $diffDays = $now->diffInDays($selesai, false);
            $diffHours = $now->diffInHours($selesai, false);

            return [
                'id'             => $p->id,
                'tahun_akademik' => $p->tahun_akademik,
                'jenis_periode'  => $p->jenis_periode,
                'mulai'          => $mulai->translatedFormat('d F Y, H:i') . ' WIB',
                'selesai'        => $selesai->translatedFormat('d F Y, H:i') . ' WIB',
                'is_open'        => $isOpen,
                'sisa_hari'      => $diffDays > 0 ? $diffDays : ($diffHours > 0 ? 1 : 0),
                'status_label'   => $now < $mulai ? 'Akan Dibuka' : ($isOpen ? 'Sedang Dibuka' : 'Ditutup'),
            ];
        };

        // 6. DAFTAR PENGAJUAN MENUNGGU APPROVAL (TOP 5)
        $pendingApprovalsList = Pengajuan::with(['items.barang', 'user'])
            ->where('status', 'diverifikasi_admin')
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

        // 7. TOP 5 UNIT DENGAN PENGAJUAN TERBANYAK
        $topUnits = Pengajuan::select('unit', DB::raw('count(*) as total_pengajuan'), DB::raw('sum(total_nilai) as total_nominal'))
            ->whereNotNull('unit')
            ->where('unit', '!=', '')
            ->groupBy('unit')
            ->orderBy('total_pengajuan', 'desc')
            ->take(5)
            ->get();

        // 8. LOG AKTIVITAS TERBARU
        $recentLogs = [];
        try {
            $recentLogs = DB::table('admin_activity_logs')
                ->leftJoin('users', 'admin_activity_logs.user_id', '=', 'users.id')
                ->select(
                    'admin_activity_logs.id',
                    'admin_activity_logs.action',
                    'admin_activity_logs.description',
                    'admin_activity_logs.created_at',
                    'users.name as user_name',
                    'users.email as user_email'
                )
                ->orderBy('admin_activity_logs.created_at', 'desc')
                ->take(6)
                ->get()
                ->map(function ($log) {
                    return [
                        'id'          => $log->id,
                        'action'      => $log->action,
                        'description' => $log->description,
                        'user_name'   => $log->user_name ?? 'Sistem',
                        'time_ago'    => $log->created_at ? Carbon::parse($log->created_at)->diffForHumans() : '-',
                    ];
                });
        } catch (\Exception $e) {
            $recentLogs = [];
        }

        return response()->json([
            'success' => true,
            'data'    => [
                'metrics' => [
                    'pending_approval'        => $pendingApproval,
                    'total_pengajuan'         => $totalPengajuan,
                    'disetujui'               => $disetujui,
                    'diajukan'                => $diajukan,
                    'ditolak'                 => $ditolak,
                    'total_nominal_disetujui' => $totalNominalDisetujui,
                    'total_users'             => $totalUsers,
                    'superadmin_count'        => $superadminCount,
                    'admin_count'             => $adminCount,
                    'user_count'              => $userCount,
                    'total_barang'            => $totalBarang,
                    'low_stock_barang'        => $lowStockBarang,
                    'total_stok_fisik'        => $totalStokFisik,
                    'open_tickets'            => $openTickets,
                    'total_stock_opname'      => $totalStockOpname,
                ],
                'periode' => [
                    'pengajuan'    => $formatPeriode($periodePengajuan),
                    'stock_opname' => $formatPeriode($periodeStockOpname),
                ],
                'pending_approvals' => $pendingApprovalsList,
                'top_units'         => $topUnits,
                'recent_logs'       => $recentLogs,
            ]
        ], 200);
    }
}
