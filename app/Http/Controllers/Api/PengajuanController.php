<?php

namespace App\Http\Controllers\Api;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use App\Http\Controllers\Controller;
use App\Models\Pengajuan;
use App\Models\PengajuanItem;
use App\Models\Periode;
use App\Models\StockOpname;
use App\Models\Notification;
use App\Models\User;
use App\Models\Barang;
use App\Models\PengajuanLampiran;
use App\Models\PengajuanRevisionLog;
use App\Exports\TemplatePengajuanExport;
use Maatwebsite\Excel\Facades\Excel;
use App\Imports\BarangATKImport;

use Illuminate\Http\Request;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class PengajuanController extends Controller
{
    /**
     * GET /api/pengajuan
     * User → riwayat miliknya sendiri (atau query ?user_id=)
     * Admin/Superadmin → semua pengajuan dengan pencarian & filter lengkap
     */
    public function index(Request $request)
    {
        $user = Auth::user();
        $query = Pengajuan::with(['items.barang', 'items.claimedBy', 'user', 'lampirans', 'pengambilan'])
            ->orderBy('created_at', 'desc');

        // Jika requester adalah user biasa (role 3), HANYA boleh melihat miliknya sendiri
        if ($user && $user->isUser()) {
            $query->where('user_id', $user->id);
        } elseif ($request->filled('user_id') && $request->user_id !== 'all') {
            $query->where('user_id', $request->user_id);
        }

        // Pencarian Kata Kunci (ID Pengajuan, Nama Pemohon, Unit, Nama Barang, Nomor Dokumen)
        if ($request->filled('search')) {
            $s = trim($request->search);
            $query->where(function ($q) use ($s) {
                $q->where('id', 'like', "%$s%")
                  ->orWhere('nama_pemohon', 'like', "%$s%")
                  ->orWhere('unit', 'like', "%$s%")
                  ->orWhere('jabatan', 'like', "%$s%")
                  ->orWhere('tahun_akademik', 'like', "%$s%")
                  ->orWhere('status', 'like', "%$s%")
                  ->orWhereHas('user', function ($uq) use ($s) {
                      $uq->where('name', 'like', "%$s%")
                         ->orWhere('email', 'like', "%$s%");
                  })
                  ->orWhereHas('items.barang', function ($bq) use ($s) {
                      $bq->where('nama', 'like', "%$s%")
                         ->orWhere('kode', 'like', "%$s%");
                  });
            });
        }

        // Filter Status
        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        // Filter Unit
        if ($request->filled('unit') && $request->unit !== 'all') {
            $query->where('unit', $request->unit);
        }

        // Filter Tahun Akademik
        if ($request->filled('tahun_akademik') && $request->tahun_akademik !== 'all') {
            if (is_array($request->tahun_akademik)) {
                $query->whereIn('tahun_akademik', $request->tahun_akademik);
            } else {
                $query->where('tahun_akademik', $request->tahun_akademik);
            }
        }

        // Filter Rentang Tanggal
        if ($request->filled('start_date') && $request->filled('end_date')) {
            $query->whereBetween('created_at', [$request->start_date . ' 00:00:00', $request->end_date . ' 23:59:59']);
        }

        return response()->json($query->get());
    }

    /**
     * GET /api/pengajuan/check/{user}/{tahun}
     * Dipakai di STEP 1:
     * - Untuk menampilkan pesan "Anda sudah pernah mengajukan..."
     * - Cek berdasarkan user_id + tahun_akademik dan keberadaan stock opname
     */
    public function checkUserPengajuan($userId, $tahunAkademik)
    {
        $sudah = Pengajuan::where('user_id', $userId)
            ->where('tahun_akademik', $tahunAkademik)
            ->exists();

        $now = Carbon::now('Asia/Jakarta');
        $periode = Periode::where('tahun_akademik', $tahunAkademik)->first();
        if (!$periode) {
            $periode = Periode::where('mulai', '<=', $now)->where('selesai', '>=', $now)->first();
        }

        $hasStockOpname = false;
        if ($periode) {
            $hasStockOpname = StockOpname::where('user_id', $userId)
                ->where('created_at', '>=', Carbon::parse($periode->mulai)->subDays(7))
                ->exists();

            if (!$hasStockOpname) {
                $hasStockOpname = StockOpname::where('user_id', $userId)->exists();
            }
        } else {
            $hasStockOpname = StockOpname::where('user_id', $userId)->exists();
        }

        return response()->json([
            'already'          => $sudah,
            'has_stock_opname' => $hasStockOpname,
        ]);
    }

    /**
     * POST /api/pengajuan
     * Simpan pengajuan baru milik user tertentu
     * + Hanya 1x per tahun akademik per user
     * + Hanya boleh kalau periode tahun akademik itu sedang dibuka
     * + Hanya boleh jika user sudah melakukan stock opname
     */
    public function store(Request $request)
    {
        $user = Auth::user();

        // Validasi data
        $validated = $request->validate([
            'tahun_akademik'          => 'required',
            'nama_pemohon'            => 'required',
            'jabatan'                 => 'required',
            'unit'                    => 'required',
            'user_id'                 => 'nullable|exists:users,id',
            'items'                   => 'required|array|min:1',

            'items.*.id'              => 'required|integer|exists:barangs,id',
            'items.*.kebutuhanTotal'  => 'nullable|numeric',
            'items.*.sisaStok'        => 'nullable|numeric',
            'items.*.jumlahDiajukan'  => 'required|numeric|min:1',
            'items.*.estimasiNilai'   => 'nullable|numeric',
        ]);

        $tahunAkademik = $validated['tahun_akademik'];
        // Jika user biasa, SELALU gunakan ID sendiri dari token Sanctum
        $userId        = ($user && $user->isUser()) ? $user->id : ($validated['user_id'] ?? $user->id);
        $validated['user_id'] = $userId;
        $now           = Carbon::now('Asia/Jakarta');

        // 1. CEK PERIODE TAHUN AKADEMIK INI MASIH DIBUKA
        $periode = Periode::where('tahun_akademik', $tahunAkademik)
            ->where('mulai', '<=', $now)
            ->where('selesai', '>=', $now)
            ->first();

        if (!$periode) {
            return response()->json([
                'success' => false,
                'message' => 'Periode pengajuan untuk tahun akademik ini belum dibuka atau sudah ditutup.',
            ], 422);
        }

        if (!$now->between($periode->mulai, $periode->selesai) || !$periode->is_open) {
            return response()->json([
                'success' => false,
                'message' => 'Periode pengajuan saat ini tidak aktif.',
            ], 422);
        }

        // 1.5. CEK: USER SUDAH MELAKUKAN STOCK OPNAME PADA PERIODE INI?
        // Superadmin bypass: Jika sesi adalah Superadmin, abaikan kewajiban stock opname
        $isSuperAdmin = $request->user() && $request->user()->isSuperAdmin();
        $hasStockOpname = false;

        if ($isSuperAdmin) {
            $hasStockOpname = true;
        } else {
            $hasStockOpname = StockOpname::where('user_id', $userId)
                ->where('created_at', '>=', Carbon::parse($periode->mulai)->subDays(7))
                ->exists();

            if (!$hasStockOpname) {
                $hasStockOpname = StockOpname::where('user_id', $userId)->exists();
            }
        }

        if (!$hasStockOpname) {
            return response()->json([
                'success' => false,
                'message' => 'Anda belum melakukan Stock Opname pada periode pengajuan ini. Silakan lakukan Stock Opname terlebih dahulu sebelum membuat pengajuan ATK.',
            ], 422);
        }

        // 1.6. CEK & SET UNIT USER (1 UNIT PER PERIODE, RESET SAAT GANTI PERIODE)
        $user = User::findOrFail($userId);

        if ($user->unit_tahun_akademik !== $tahunAkademik) {
            // Periode berbeda → reset, user boleh pilih unit baru
            $user->unit = $validated['unit'];
            $user->unit_tahun_akademik = $tahunAkademik;
            $user->save();
        } elseif (!empty($user->unit) && $user->unit !== $validated['unit']) {
            // Periode sama tapi unit beda → tolak
            return response()->json([
                'success' => false,
                'message' => 'Pada periode ini Anda sudah terdaftar di unit "' . $user->unit . '". Unit hanya bisa diganti saat periode baru.',
            ], 422);
        } elseif (empty($user->unit)) {
            // Belum pernah set unit
            $user->unit = $validated['unit'];
            $user->unit_tahun_akademik = $tahunAkademik;
            $user->save();
        }

        // 2. CEK: USER SUDAH PERNAH MENGAJUKAN DI TAHUN INI?
        $sudahAda = Pengajuan::where('user_id', $userId)
            ->where('tahun_akademik', $tahunAkademik)
            ->exists();

        if ($sudahAda) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah pernah mengajukan ATK pada tahun akademik ini. Pengajuan hanya diperbolehkan satu kali per periode.',
            ], 422);
        }

        // 3. SIMPAN PENGAJUAN & DETAIL ITEM DALAM SATU TRANSAKSI DATABASE
        return DB::transaction(function () use ($validated, $userId) {
            // Ambil semua barang terkait
            $itemIds = collect($validated['items'])->pluck('id')->unique();
            $barangs = Barang::whereIn('id', $itemIds)->get()->keyBy('id');

            // Ambil stock opname user untuk barang-barang ini
            $stockOpnames = StockOpname::where('user_id', $userId)
                ->whereIn('barang_id', $itemIds)
                ->get()
                ->keyBy('barang_id');

            $processedItems = [];
            $totalNilai = 0;
            $totalJumlahDiajukan = 0;

            foreach ($validated['items'] as $item) {
                $barang = $barangs->get($item['id']);
                if (!$barang) continue;

                // Harga resmi dari master barang (fallback ke input jika master = 0)
                $hargaSatuan = ($barang->harga_satuan > 0) ? (int)$barang->harga_satuan : (int)($item['estimasiNilai'] ?? 0);

                // Sisa stok riil dari hasil verifikasi/stok fisik Stock Opname
                $so = $stockOpnames->get($item['id']);
                $sisaStok = $so
                    ? ($so->hasil_verifikasi !== null ? (int)$so->hasil_verifikasi : (int)$so->stok_fisik)
                    : (int)($item['sisaStok'] ?? 0);

                $jumlahDiajukan = max(1, (int)($item['jumlahDiajukan'] ?? $item['jumlah_diajukan'] ?? 1));
                
                // Rumus Baru: Kebutuhan Total = Jumlah Diajukan + Sisa Stok (pencegahan manipulasi client-side)
                $kebutuhanTotal = $jumlahDiajukan + $sisaStok;
                $subtotal = $jumlahDiajukan * $hargaSatuan;

                $totalNilai += $subtotal;
                $totalJumlahDiajukan += $jumlahDiajukan;

                $processedItems[] = [
                    'barang_id'       => $item['id'],
                    'kebutuhan_total' => $kebutuhanTotal,
                    'sisa_stok'       => $sisaStok,
                    'jumlah_diajukan' => $jumlahDiajukan,
                    'harga_satuan'    => $hargaSatuan,
                    'subtotal'        => $subtotal,
                ];
            }

            // Simpan Header Pengajuan
            $pengajuan = Pengajuan::create([
                'tahun_akademik'        => $validated['tahun_akademik'],
                'nama_pemohon'          => $validated['nama_pemohon'],
                'jabatan'               => $validated['jabatan'],
                'unit'                  => $validated['unit'],
                'status'                => 'diajukan',
                'total_nilai'           => $totalNilai,
                'total_jumlah_diajukan' => $totalJumlahDiajukan,
                'user_id'               => $userId,
            ]);

            // Simpan Detail Item Pengajuan
            foreach ($processedItems as $pItem) {
                $pItem['pengajuan_id'] = $pengajuan->id;
                PengajuanItem::create($pItem);
            }

            // Buat notifikasi untuk Admin
            $admins = User::whereIn('role_id', [1, 2])->get();
            foreach ($admins as $admin) {
                Notification::create([
                    'user_id'      => $admin->id,
                    'title'        => 'Pengajuan ATK Baru',
                    'message'      => 'Ada pengajuan ATK baru dari ' . $validated['nama_pemohon'],
                    'pengajuan_id' => $pengajuan->id,
                    'is_read'      => false,
                ]);
            }

            return response()->json([
                'success'   => true,
                'message'   => 'Pengajuan berhasil dibuat',
                'pengajuan' => $pengajuan->load('items.barang'),
            ]);
        });
    }

    /**
     * PATCH /api/pengajuan/{pengajuan}/status
     * Admin → update status pengajuan (diajukan / diverifikasi / ditolak / disetujui)
     * ✅ Tambah: ketika status menjadi "diverifikasi" → buat notifikasi untuk semua SuperAdmin
     */

    public function updateStatus(Request $request, Pengajuan $pengajuan)
{
    $validated = $request->validate([
        'status'  => 'required|in:diverifikasi_admin,disetujui,ditolak_admin',
        'user_id' => 'required|exists:users,id',
    ]);

    $user = Auth::user();

    if (!$user || (!$user->isAdmin() && !$user->isSuperAdmin())) {
        return response()->json([
            'success' => false,
            'message' => 'Akses ditolak (403 Forbidden). Anda tidak memiliki izin untuk mengubah status pengajuan ini.',
        ], 403);
    }

    $nextStatus = $validated['status'];

    // ================= ADMIN & SUPERADMIN VERIFIKASI =================
    if (in_array($nextStatus, ['diverifikasi_admin', 'ditolak_admin']) && (in_array($pengajuan->status, ['diajukan', 'pending', 'direvisi', 'draft']) || $user->isSuperAdmin() || $user->role_id === 1)) {
        $catatanAdmin = $request->input('catatan_admin') ?: ($nextStatus === 'ditolak_admin' ? 'Pengajuan ditolak oleh Admin' : null);

        $pengajuan->update([
            'status'        => $nextStatus,
            'catatan_admin' => $catatanAdmin,
            'verified_by'   => Auth::id(),
            'verified_at'   => now(),
        ]);

        // LOG ACTIVITY
        $actionName = ($nextStatus === 'ditolak_admin') ? 'tolak_pengajuan' : 'verifikasi_pengajuan';
        $actorName  = ($user->role_id === 1) ? 'Super Admin' : 'Admin';
        $descText   = ($nextStatus === 'ditolak_admin') ? "{$actorName} menolak Pengajuan #{$pengajuan->id}" : "{$actorName} memverifikasi Pengajuan #{$pengajuan->id}";

        \Illuminate\Support\Facades\DB::table('admin_activity_logs')->insert([
            'user_id'     => Auth::id() ?? $validated['user_id'],
            'action'      => $actionName,
            'description' => $descText,
            'details'     => json_encode(['status' => $nextStatus, 'catatan' => $request->input('catatan_admin')]),
            'ip_address'  => $request->ip(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        // hapus notif admin
        Notification::where('pengajuan_id', $pengajuan->id)
            ->where('user_id', $user->id)
            ->delete();

        if ($nextStatus === 'diverifikasi_admin') {
            // notif ke superadmin
            $superAdmins = User::where('role_id', 1)->get();
            foreach ($superAdmins as $sa) {
                Notification::create([
                    'user_id'      => $sa->id,
                    'title'        => 'Pengajuan Menunggu Persetujuan',
                    'message'      => 'Pengajuan ATK telah diverifikasi admin.',
                    'pengajuan_id' => $pengajuan->id,
                    'is_read'      => false,
                ]);
            }
            $message = 'Pengajuan berhasil diverifikasi';
        } else {
            // notif ke user pemohon
            Notification::create([
                'user_id'      => $pengajuan->user_id,
                'title'        => 'Pengajuan ATK Ditolak',
                'message'      => 'Pengajuan ATK Anda ditolak. Catatan: ' . $request->input('catatan_admin'),
                'pengajuan_id' => $pengajuan->id,
                'is_read'      => false,
            ]);
            $message = 'Pengajuan berhasil ditolak';
        }

        return response()->json([
            'success' => true,
            'message' => $message,
            'pengajuan' => $pengajuan,
        ]);
    }

    // ================= SUPERADMIN APPROVAL / REJECTION =================
    if ($user->role_id === 1 && in_array($nextStatus, ['disetujui', 'ditolak_admin'])) {
        Notification::where('pengajuan_id', $pengajuan->id)->delete();

        $pengajuan->update([
            'status'       => $nextStatus,
            'approved_by'  => Auth::id(),
            'approved_at'  => now(),
        ]);

        // LOG ACTIVITY
        \Illuminate\Support\Facades\DB::table('admin_activity_logs')->insert([
            'user_id'     => Auth::id() ?? $validated['user_id'],
            'action'      => 'verifikasi_pengajuan',
            'description' => "Super Admin memproses Pengajuan #{$pengajuan->id}",
            'details'     => json_encode(['status' => $nextStatus]),
            'ip_address'  => $request->ip(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Pengajuan berhasil diproses superadmin',
            'pengajuan' => $pengajuan,
        ]);
    }

    return response()->json([
        'success' => false,
        'message' => 'Akses ditolak atau status pengajuan tidak dapat diproses',
    ], 422);
}


    /**
     * GET /api/analisis-barang
     */
    public function analisisBarang(Request $request)
    {
        $request->validate([
            'barang_id'      => 'required|integer|exists:barangs,id',
            'tahun_akademik' => 'nullable|string',
            'unit'           => 'nullable|string',
        ]);

        $barangId      = $request->query('barang_id');
        $tahunAkademik = $request->query('tahun_akademik');
        $unit          = $request->query('unit');
        
        // Info barang
        $barang = DB::table('barangs')->where('id', $barangId)->first();

        if (!$barang) {
            return response()->json([
                'success' => false,
                'message' => 'Barang tidak ditemukan.',
            ], 404);
        }

        // Base query (join ke pengajuans)
        $baseQuery = DB::table('pengajuan_items')
            ->join('pengajuans', 'pengajuan_items.pengajuan_id', '=', 'pengajuans.id')
            ->where('pengajuan_items.barang_id', $barangId);

        // Filter tahun akademik (kecuali "all")
        if ($tahunAkademik && $tahunAkademik !== 'all') {
            $baseQuery->where('pengajuans.tahun_akademik', $tahunAkademik);
        }

        // Filter unit (kecuali "all")
        if ($unit && $unit !== 'all') {
            $baseQuery->where('pengajuans.unit', $unit);
        }

        // Ringkasan total semua unit
        $summary = (clone $baseQuery)
            ->selectRaw('
                SUM(pengajuan_items.kebutuhan_total) as total_kebutuhan,
                SUM(pengajuan_items.sisa_stok)       as total_sisa_stok,
                SUM(pengajuan_items.jumlah_diajukan) as total_diajukan
            ')
            ->first();

        if (!$summary || !$summary->total_diajukan) {
            return response()->json([
                'success' => true,
                'message' => 'Belum ada data pengajuan untuk barang ini dengan filter yang dipilih.',
                'barang'  => $barang,
                'summary' => null,
                'per_unit'=> [],
            ]);
        }

        // Group per unit
        $perUnitRows = (clone $baseQuery)
            ->selectRaw('
                pengajuans.unit as unit,
                SUM(pengajuan_items.kebutuhan_total) as total_kebutuhan,
                SUM(pengajuan_items.sisa_stok)       as total_sisa_stok,
                SUM(pengajuan_items.jumlah_diajukan) as total_diajukan
            ')
            ->groupBy('pengajuans.unit')
            ->orderBy('pengajuans.unit')
            ->get();

        $perUnit = $perUnitRows->map(function ($row) {
            $row->penggunaan = ($row->total_kebutuhan ?? 0) - ($row->total_sisa_stok ?? 0);
            return $row;
        });

        $summaryData = [
            'total_kebutuhan' => (int) $summary->total_kebutuhan,
            'total_sisa_stok' => (int) $summary->total_sisa_stok,
            'total_diajukan'  => (int) $summary->total_diajukan,
            'penggunaan'      => (int) $summary->total_kebutuhan - (int) $summary->total_sisa_stok,
        ];

        return response()->json([
            'success'        => true,
            'message'        => 'Data analisis berhasil diambil.',
            'barang'         => [
                'id'     => $barang->id,
                'nama'   => $barang->nama,
                'satuan' => $barang->satuan,
            ],
            'tahun_akademik' => $tahunAkademik,
            'unit_filter'    => $unit,
            'summary'        => $summaryData,
            'per_unit'       => $perUnit,
        ]);
    }

    /**
     * PATCH /api/pengajuan/{pengajuan}/revisi
     * revisiItems - sesuai kode kamu
     */

    public function revisiItems(Request $request, Pengajuan $pengajuan)
{
    Log::info('REVISI MASUK', $request->all());

    $user = Auth::user();
    if (!$user || (!$user->isAdmin() && !$user->isSuperAdmin())) {
        return response()->json([
            'success' => false,
            'message' => 'Akses ditolak (403 Forbidden). Anda tidak memiliki izin untuk merevisi item pengajuan.',
        ], 403);
    }

    $validated = $request->validate([
        'items'                     => 'required|array|min:1',
        'items.*.id'                => 'required|integer|exists:pengajuan_items,id',
        'items.*.jumlah_disetujui'  => 'required|integer|min:0',
        'items.*.catatan_revisi'    => 'nullable|string',
        'items.*.kebutuhan_total'   => 'nullable|integer|min:0', // ini akan kita map ke kebutuhan_total_admin
        'items.*.sisa_stok'         => 'nullable|integer|min:0', // ini akan kita map ke sisa_stok_admin
        'actor_user_id'             => 'nullable|exists:users,id',
    ]);

    if ($pengajuan->status !== 'diajukan') {
        return response()->json([
            'success' => false,
            'message' => 'Pengajuan tidak bisa direvisi karena status sudah ' . $pengajuan->status,
        ], 422);
    }

    foreach ($validated['items'] as $rev) {
        $itemModel = PengajuanItem::where('pengajuan_id', $pengajuan->id)
            ->where('id', $rev['id'])
            ->first();

        if ($itemModel) {
            $updateData = [
                'jumlah_disetujui' => $rev['jumlah_disetujui'],
                'catatan_revisi'   => $rev['catatan_revisi'] ?? null,
            ];

            if (isset($rev['kebutuhan_total'])) {
                $updateData['kebutuhan_total_admin'] = $rev['kebutuhan_total'];
            }
            if (isset($rev['sisa_stok'])) {
                $updateData['sisa_stok_admin'] = $rev['sisa_stok'];
            }

            $itemModel->update($updateData);
        }
    }

    // 🔁 hitung ulang total berdasarkan jumlah_disetujui
    $items = PengajuanItem::where('pengajuan_id', $pengajuan->id)->get();

    $totalJumlah = 0;
    $totalNilai  = 0;

    foreach ($items as $it) {
        $qty = $it->jumlah_disetujui ?? 0;
        $totalJumlah += $qty;
        $totalNilai  += $qty * $it->harga_satuan;
    }

    $user = Auth::user();

    $pengajuan->update([
        'total_jumlah_diajukan' => $totalJumlah,
        'total_nilai'           => $totalNilai,
        'verified_by' => Auth::id(),
        'verified_at' => now(),
    ]);

    return response()->json([
        'success'   => true,
        'message'   => 'Revisi berhasil disimpan',
        'pengajuan' => $pengajuan->load('items.barang'),
    ]);
}




/**
 * GET /api/approval
 * Super Admin → list pengajuan untuk verifikasi & riwayat approval
 * Mendukung filter ?status=diverifikasi_admin (default) atau ?status=disetujui
 */
    public function approvalList(Request $request)
    {
        $status = $request->query('status', 'diverifikasi_admin');

        $query = Pengajuan::with(['items.barang', 'user', 'approvedBy', 'verifiedBy']);

        if ($status === 'disetujui' || $status === 'approved') {
            $data = $query->whereIn('status', ['disetujui', 'approved', 'selesai'])
                ->orderBy('approved_at', 'desc')
                ->orderBy('updated_at', 'desc')
                ->get();
            return response()->json($data);
        }

        if ($status === 'all') {
            $pending = (clone $query)->where('status', 'diverifikasi_admin')
                ->orderBy('created_at', 'desc')->get();
            $approved = (clone $query)->whereIn('status', ['disetujui', 'approved', 'selesai'])
                ->orderBy('approved_at', 'desc')
                ->orderBy('updated_at', 'desc')->get();
            return response()->json([
                'pending'  => $pending,
                'approved' => $approved,
            ]);
        }

        // Default: diverifikasi_admin
        $data = $query->where('status', 'diverifikasi_admin')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json($data);
    }

    /**
     * PATCH /api/approval/{pengajuan}
     * Super Admin menyetujui pengajuan yang sudah diverifikasi admin.
     * Status berubah: diverifikasi_admin → disetujui
     */
    public function approveBySuperAdmin(Request $request, Pengajuan $pengajuan)
    {
        $user = Auth::user();

        // Hanya superadmin (role_id = 1)
        if (!$user || $user->role_id !== 1) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya Super Admin yang dapat menyetujui pengajuan.',
            ], 403);
        }

        // Hanya pengajuan berstatus diverifikasi_admin yang bisa di-approve
        if ($pengajuan->status !== 'diverifikasi_admin') {
            return response()->json([
                'success' => false,
                'message' => "Pengajuan #{$pengajuan->id} tidak dapat disetujui karena status saat ini adalah '{$pengajuan->status}'. Hanya pengajuan berstatus 'diverifikasi_admin' yang dapat disetujui.",
            ], 422);
        }

        // Update status menjadi 'disetujui' agar masuk ke halaman Klaim Barang
        $pengajuan->update([
            'status'      => 'disetujui',
            'approved_by' => $user->id,
            'approved_at' => now(),
        ]);

        // Hapus notifikasi superadmin terkait pengajuan ini
        Notification::where('pengajuan_id', $pengajuan->id)
            ->where('user_id', $user->id)
            ->delete();

        // Kirim notifikasi ke user pemohon
        Notification::create([
            'user_id'      => $pengajuan->user_id,
            'title'        => 'Pengajuan ATK Disetujui',
            'message'      => "Pengajuan ATK #{$pengajuan->id} ({$pengajuan->tahun_akademik}) telah disetujui oleh Super Admin. Silakan tunggu proses klaim barang.",
            'pengajuan_id' => $pengajuan->id,
            'is_read'      => false,
        ]);

        // Log aktivitas
        DB::table('admin_activity_logs')->insert([
            'user_id'     => $user->id,
            'action'      => 'approve_pengajuan_superadmin',
            'description' => "Super Admin menyetujui Pengajuan #{$pengajuan->id} milik {$pengajuan->nama_pemohon} ({$pengajuan->unit})",
            'details'     => json_encode([
                'pengajuan_id' => $pengajuan->id,
                'old_status'   => 'diverifikasi_admin',
                'new_status'   => 'disetujui',
            ]),
            'ip_address'  => $request->ip(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        return response()->json([
            'success'   => true,
            'message'   => "Pengajuan #{$pengajuan->id} berhasil disetujui oleh Super Admin.",
            'pengajuan' => $pengajuan->fresh(['items.barang', 'user']),
        ]);
    }

    public function importBarangATK(Request $request)
    {
        $request->validate([
            'file' => 'required|mimes:xlsx,xls',
            'actor_user_id' => 'required|exists:users,id',
        ]);

        try {
            Excel::import(
                new BarangATKImport($request->actor_user_id),
                $request->file('file')
            );

            return response()->json([
                'success' => true,
                'message' => 'Import barang ATK berhasil'
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 500);
        }
    }

    public function checkLimit(Request $request, $userId)
    {
        $authUser = $request->user();
        if ($authUser && $authUser->isUser()) {
            $userId = $authUser->id;
        }

        $tahun = $request->query('tahun');

        if (!$tahun) {
            return response()->json([
                'already' => false,
                'has_stock_opname' => false,
            ]);
        }

        $exists = Pengajuan::where('user_id', $userId)
            ->where('tahun_akademik', $tahun)
            ->exists();

        $now = Carbon::now('Asia/Jakarta');
        $periode = Periode::where('tahun_akademik', $tahun)->first();
        if (!$periode) {
            $periode = Periode::where('mulai', '<=', $now)->where('selesai', '>=', $now)->first();
        }

        $isSuperAdmin = $authUser && $authUser->isSuperAdmin();

        $hasStockOpname = false;
        if ($isSuperAdmin) {
            $hasStockOpname = true;
        } elseif ($periode) {
            $hasStockOpname = StockOpname::where('user_id', $userId)
                ->where('created_at', '>=', Carbon::parse($periode->mulai)->subDays(7))
                ->exists();

            if (!$hasStockOpname) {
                $hasStockOpname = StockOpname::where('user_id', $userId)->exists();
            }
        } else {
            $hasStockOpname = StockOpname::where('user_id', $userId)->exists();
        }

        return response()->json([
            'already' => $isSuperAdmin ? false : $exists,
            'has_stock_opname' => $hasStockOpname,
        ]);
    }

    /**
     * GET /api/pengajuan/user-statistik
     * Data agregat untuk grafik riwayat pengajuan milik user tertentu.
     * Query: user_id (required), tahun_akademik (optional), status (optional)
     */
    public function userStatistik(Request $request)
    {
        $authUser = $request->user();

        // Cegah IDOR: user biasa HANYA boleh mengakses statistiknya sendiri
        if ($authUser && $authUser->isUser()) {
            $userId = $authUser->id;
        } else {
            $request->validate([
                'user_id' => 'required|integer|exists:users,id',
            ]);
            $userId = (int) $request->query('user_id', $authUser ? $authUser->id : 0);
        }

        $request->validate([
            'tahun_akademik'  => 'nullable|array',
            'tahun_akademik.*'=> 'string',
            'status'          => 'nullable|string',
        ]);

        $tahunFilter = $request->query('tahun_akademik');
        $statusFilter = $request->query('status');

        $query = Pengajuan::query()
            ->where('user_id', $userId)
            ->with(['items.barang']);

        if ($tahunFilter) {
            if (is_array($tahunFilter)) {
                if (!in_array('all', $tahunFilter)) {
                    $query->whereIn('tahun_akademik', $tahunFilter);
                }
            } else if ($tahunFilter !== 'all') {
                $query->where('tahun_akademik', $tahunFilter);
            }
        }

        if ($statusFilter && $statusFilter !== 'all') {
            $query->where('status', $statusFilter);
        }

        $pengajuans = $query->orderBy('created_at', 'desc')->get();

        $totalPengajuan = $pengajuans->count();
        $totalNilaiDiajukan = 0;
        $totalNilaiDisetujui = 0;
        $totalQtyDiajukan = 0;
        $totalQtyDisetujui = 0;

        $trenMap = [];
        $komposisiMap = [];
        $perbandinganMap = [];

        foreach ($pengajuans as $p) {
            $tahun = $p->tahun_akademik;
            $tahunKey = $tahun ?: 'Tanpa Tahun';

            if (!isset($trenMap[$tahunKey])) {
                $trenMap[$tahunKey] = [
                    'tahun' => $tahunKey,
                    'nilai_diajukan' => 0,
                    'nilai_disetujui' => 0,
                ];
            }
            if (!isset($perbandinganMap[$tahunKey])) {
                $perbandinganMap[$tahunKey] = [
                    'tahun' => $tahunKey,
                    'diajukan' => 0,
                    'disetujui' => 0,
                ];
            }

            $pengajuanNilaiDiajukan = 0;
            $pengajuanNilaiDisetujui = 0;
            $pengajuanQtyDiajukan = 0;
            $pengajuanQtyDisetujui = 0;

            foreach ($p->items as $item) {
                $qtyDiajukan = (int) ($item->jumlah_diajukan ?? 0);
                $qtyDisetujui = (int) ($item->jumlah_disetujui ?? $qtyDiajukan);
                $harga = (int) ($item->harga_satuan ?? 0);

                $nilaiDiajukan = $qtyDiajukan * $harga;
                $nilaiDisetujui = $qtyDisetujui * $harga;

                $pengajuanNilaiDiajukan += $nilaiDiajukan;
                $pengajuanNilaiDisetujui += $nilaiDisetujui;
                $pengajuanQtyDiajukan += $qtyDiajukan;
                $pengajuanQtyDisetujui += $qtyDisetujui;

                $namaBarang = $item->barang->nama ?? 'Barang Lainnya';
                if (!isset($komposisiMap[$namaBarang])) {
                    $komposisiMap[$namaBarang] = [
                        'nama_barang' => $namaBarang,
                        'qty_diajukan' => 0,
                        'qty_disetujui' => 0,
                        'nilai_disetujui' => 0,
                    ];
                }
                $komposisiMap[$namaBarang]['qty_diajukan'] += $qtyDiajukan;
                $komposisiMap[$namaBarang]['qty_disetujui'] += $qtyDisetujui;
                $komposisiMap[$namaBarang]['nilai_disetujui'] += $nilaiDisetujui;
            }

            $trenMap[$tahunKey]['nilai_diajukan'] += $pengajuanNilaiDiajukan;
            $trenMap[$tahunKey]['nilai_disetujui'] += $pengajuanNilaiDisetujui;

            $perbandinganMap[$tahunKey]['diajukan'] += $pengajuanQtyDiajukan;
            $perbandinganMap[$tahunKey]['disetujui'] += $pengajuanQtyDisetujui;

            $totalNilaiDiajukan += $pengajuanNilaiDiajukan;
            $totalNilaiDisetujui += $pengajuanNilaiDisetujui;
            $totalQtyDiajukan += $pengajuanQtyDiajukan;
            $totalQtyDisetujui += $pengajuanQtyDisetujui;
        }

        $trenData = array_values($trenMap);
        $perbandinganData = array_values($perbandinganMap);

        $komposisiData = array_values($komposisiMap);
        usort($komposisiData, function ($a, $b) {
            return $b['nilai_disetujui'] <=> $a['nilai_disetujui'];
        });

        $tahunList = array_keys($trenMap);
        sort($tahunList);

        // =========================================================================
        // Perhitungan Baseline Historis & Rasio Penekanan Pengadaan ATK (Modul 8)
        // Formula: Rasio Penekanan (%) = (1 - (Total Barang Diajukan / Rerata Historis)) * 100%
        // =========================================================================
        $allUserPengajuans = Pengajuan::where('user_id', $userId)
            ->with('items')
            ->get();

        $historicalYearGroups = [];
        $allHistoricalQty = 0;
        $totalHistoricalSubmissions = $allUserPengajuans->count();

        foreach ($allUserPengajuans as $hp) {
            $hYear = $hp->tahun_akademik ?: 'other';
            $hQty = (int) $hp->items->sum('jumlah_diajukan');
            $allHistoricalQty += $hQty;
            if (!isset($historicalYearGroups[$hYear])) {
                $historicalYearGroups[$hYear] = 0;
            }
            $historicalYearGroups[$hYear] += $hQty;
        }

        $totalHistoricalYears = count($historicalYearGroups);
        $rerataHistorisQty = $totalHistoricalYears > 0 
            ? round($allHistoricalQty / $totalHistoricalYears, 1) 
            : 0;

        $rasioPenekanan = null;
        $rasioPenekananStatus = 'new_user';

        if ($rerataHistorisQty > 0) {
            $rasioPenekanan = round((1 - ($totalQtyDiajukan / $rerataHistorisQty)) * 100, 1);
            if ($rasioPenekanan > 0) {
                $rasioPenekananStatus = 'positive';
            } elseif ($rasioPenekanan < 0) {
                $rasioPenekananStatus = 'negative';
            } else {
                $rasioPenekananStatus = 'neutral';
            }
        }

        return response()->json([
            'success' => true,
            'filters' => [
                'tahun_list' => $tahunList,
                'status_list' => [
                    ['value' => 'all', 'label' => 'Semua'],
                    ['value' => 'diajukan', 'label' => 'Diajukan'],
                    ['value' => 'disetujui', 'label' => 'Disetujui'],
                    ['value' => 'selesai', 'label' => 'Selesai'],
                ],
            ],
            'summary' => [
                'total_pengajuan' => $totalPengajuan,
                'total_nilai_diajukan' => $totalNilaiDiajukan,
                'total_nilai_disetujui' => $totalNilaiDisetujui,
                'total_qty_diajukan' => $totalQtyDiajukan,
                'total_qty_disetujui' => $totalQtyDisetujui,
                'selisih_nilai' => $totalNilaiDisetujui - $totalNilaiDiajukan,
                'rerata_historis_qty' => $rerataHistorisQty,
                'total_historical_years' => $totalHistoricalYears,
                'total_historical_submissions' => $totalHistoricalSubmissions,
                'rasio_penekanan' => $rasioPenekanan,
                'rasio_penekanan_status' => $rasioPenekananStatus,
            ],
            'tren_tahun' => $trenData,
            'perbandingan_barang' => $perbandinganData,
            'komposisi_barang' => $komposisiData,
        ]);
    }

    /**
     * PATCH /api/pengajuan/{pengajuan}/user-revisi
     * User → revisi item pengajuan milik sendiri (selama status masih 'diajukan')
     * Logic: kebutuhan_total - sisa_stok = jumlah_diajukan
     * Mendukung update, penambahan barang baru, dan penghapusan barang.
     */
    public function userRevisiItems(Request $request, Pengajuan $pengajuan)
    {
        $validated = $request->validate([
            'items'                    => 'required|array|min:1',
            'items.*.id'               => 'nullable|integer',
            'items.*.barang_id'        => 'required|integer|exists:barangs,id',
            'items.*.kebutuhan_total'  => 'required|integer|min:0',
            'items.*.sisa_stok'        => 'required|integer|min:0',
            'catatan_revisi'           => 'nullable|string|max:1000',
        ]);

        // Pastikan status masih diajukan / draft / revisi
        $allowedStatuses = ['draft', 'diajukan', 'pending', 'menunggu_verifikasi', 'revisi'];
        if (!in_array(strtolower($pengajuan->status), $allowedStatuses)) {
            return response()->json([
                'success' => false,
                'message' => 'Pengajuan tidak bisa direvisi karena status sudah ' . $pengajuan->status,
            ], 422);
        }

        // Pastikan user hanya bisa revisi pengajuan miliknya
        $user = Auth::user();
        if ($user->role_id === 3 && $pengajuan->user_id !== $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak memiliki akses untuk merevisi pengajuan ini.',
            ], 403);
        }

        // Simpan snapshot sebelum perubahan untuk diff_json
        $oldItems = $pengajuan->items()->with('barang')->get()->map(function ($item) {
            return [
                'id'              => $item->id,
                'barang_id'       => $item->barang_id,
                'nama_barang'     => $item->barang?->nama ?? '-',
                'kebutuhan_total' => $item->kebutuhan_total,
                'sisa_stok'       => $item->sisa_stok,
                'jumlah_diajukan' => $item->jumlah_diajukan,
                'subtotal'        => $item->subtotal,
            ];
        })->toArray();

        $processedIds = [];
        $totalNilai = 0;
        $totalJumlahDiajukan = 0;

        foreach ($validated['items'] as $rev) {
            $barang = \App\Models\Barang::find($rev['barang_id']);
            if (!$barang) continue;

            $hargaSatuan = $barang->harga_satuan ?? 0;
            $jumlahDiajukan = max(0, $rev['kebutuhan_total'] - $rev['sisa_stok']);
            $subtotal = $jumlahDiajukan * $hargaSatuan;

            if (!empty($rev['id'])) {
                // Update item yang sudah ada
                $item = PengajuanItem::where('pengajuan_id', $pengajuan->id)
                    ->where('id', $rev['id'])
                    ->first();

                if ($item) {
                    $item->update([
                        'barang_id'       => $rev['barang_id'],
                        'kebutuhan_total' => $rev['kebutuhan_total'],
                        'sisa_stok'       => $rev['sisa_stok'],
                        'jumlah_diajukan' => $jumlahDiajukan,
                        'harga_satuan'    => $hargaSatuan,
                        'subtotal'        => $subtotal,
                    ]);
                    $processedIds[] = $item->id;
                }
            } else {
                // Tambah item baru yang baru dimasukkan user
                $newItem = PengajuanItem::create([
                    'pengajuan_id'    => $pengajuan->id,
                    'barang_id'       => $rev['barang_id'],
                    'kebutuhan_total' => $rev['kebutuhan_total'],
                    'sisa_stok'       => $rev['sisa_stok'],
                    'jumlah_diajukan' => $jumlahDiajukan,
                    'harga_satuan'    => $hargaSatuan,
                    'subtotal'        => $subtotal,
                ]);
                $processedIds[] = $newItem->id;
            }

            $totalJumlahDiajukan += $jumlahDiajukan;
            $totalNilai += $subtotal;
        }

        // Hapus item lama yang tidak ada lagi di daftar revisi
        PengajuanItem::where('pengajuan_id', $pengajuan->id)
            ->whereNotIn('id', $processedIds)
            ->delete();

        $pengajuan->update([
            'total_jumlah_diajukan' => $totalJumlahDiajukan,
            'total_nilai'           => $totalNilai,
        ]);

        // Simpan snapshot setelah perubahan
        $newItems = $pengajuan->items()->with('barang')->get()->map(function ($item) {
            return [
                'id'              => $item->id,
                'barang_id'       => $item->barang_id,
                'nama_barang'     => $item->barang?->nama ?? '-',
                'kebutuhan_total' => $item->kebutuhan_total,
                'sisa_stok'       => $item->sisa_stok,
                'jumlah_diajukan' => $item->jumlah_diajukan,
                'subtotal'        => $item->subtotal,
            ];
        })->toArray();

        // Catat ke PengajuanRevisionLog (Audit trail versi)
        PengajuanRevisionLog::create([
            'pengajuan_id' => $pengajuan->id,
            'revised_by'   => $user->id,
            'revised_at'   => Carbon::now('Asia/Jakarta'),
            'action_type'  => 'revisi',
            'diff_json'    => [
                'before' => $oldItems,
                'after'  => $newItems,
            ],
            'catatan'      => $validated['catatan_revisi'] ?? 'Revisi perincian barang oleh ' . $user->name,
        ]);

        return response()->json([
            'success'   => true,
            'message'   => 'Revisi pengajuan berhasil disimpan.',
            'pengajuan' => $pengajuan->load('items.barang'),
        ]);
    }

    /**
     * DELETE /api/pengajuan/{pengajuan}/items/{item}
     * Hapus 1 item tertentu dari pengajuan (hanya saat draft / diajukan / revisi)
     */
    public function deleteItem(Request $request, $pengajuanId, $itemId)
    {
        $pengajuan = Pengajuan::with('items')->findOrFail($pengajuanId);
        $user = Auth::user();

        // Ownership check
        if ($user->role_id === 3 && $pengajuan->user_id !== $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak memiliki akses ke pengajuan ini.',
            ], 403);
        }

        // Status check
        $allowedStatuses = ['draft', 'diajukan', 'pending', 'menunggu_verifikasi', 'revisi'];
        if (!in_array(strtolower($pengajuan->status), $allowedStatuses)) {
            return response()->json([
                'success' => false,
                'message' => 'Item tidak dapat dihapus karena status pengajuan sudah ' . $pengajuan->status,
            ], 422);
        }

        // Guardrail: minimal 1 item harus tersisa
        $activeItemsCount = $pengajuan->items()->count();
        if ($activeItemsCount <= 1) {
            return response()->json([
                'success' => false,
                'message' => 'Minimal harus tersisa 1 item dalam pengajuan. Jika ingin membatalkan seluruh pengajuan, silakan gunakan tombol "Batalkan Pengajuan".',
            ], 422);
        }

        $item = PengajuanItem::where('pengajuan_id', $pengajuan->id)
            ->where('id', $itemId)
            ->firstOrFail();

        $itemNama = $item->barang?->nama ?? "Item #{$itemId}";
        $itemSnapshot = [
            'id'              => $item->id,
            'barang_id'       => $item->barang_id,
            'nama_barang'     => $itemNama,
            'kebutuhan_total' => $item->kebutuhan_total,
            'sisa_stok'       => $item->sisa_stok,
            'jumlah_diajukan' => $item->jumlah_diajukan,
            'subtotal'        => $item->subtotal,
        ];

        // Soft delete item
        $item->delete();

        // Recalculate totals
        $remainingItems = $pengajuan->items()->get();
        $totalJumlahDiajukan = $remainingItems->sum('jumlah_diajukan');
        $totalNilai = $remainingItems->sum('subtotal');

        $pengajuan->update([
            'total_jumlah_diajukan' => $totalJumlahDiajukan,
            'total_nilai'           => $totalNilai,
        ]);

        // Record revision log
        PengajuanRevisionLog::create([
            'pengajuan_id' => $pengajuan->id,
            'revised_by'   => $user->id,
            'revised_at'   => Carbon::now('Asia/Jakarta'),
            'action_type'  => 'hapus_item',
            'diff_json'    => [
                'deleted_item' => $itemSnapshot,
            ],
            'catatan'      => "Menghapus item {$itemNama} dari pengajuan.",
        ]);

        return response()->json([
            'success'   => true,
            'message'   => "Item \"{$itemNama}\" berhasil dihapus dari pengajuan.",
            'pengajuan' => $pengajuan->load('items.barang'),
        ]);
    }

    /**
     * GET /api/pengajuan/{pengajuan}/revisions
     * Dapatkan riwayat revisi dan audit trail untuk pengajuan
     */
    public function getRevisionHistory($id)
    {
        $pengajuan = Pengajuan::findOrFail($id);
        $user = Auth::user();

        // Ownership check
        if ($user->role_id === 3 && $pengajuan->user_id !== $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak memiliki akses ke riwayat pengajuan ini.',
            ], 403);
        }

        $logs = PengajuanRevisionLog::with('user')
            ->where('pengajuan_id', $id)
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'data'    => $logs,
        ]);
    }

    /**
     * PATCH /api/pengajuan/{pengajuan}/cancel
     * Membatalkan pengajuan (status berubah jadi dibatalkan, butuh alasan pembatalan)
     */
    public function cancel(Request $request, $id)
    {
        $pengajuan = Pengajuan::findOrFail($id);
        $user = Auth::user();

        // Cek hak akses: User pemilik atau Admin/Superadmin
        if ($user->role_id === 3 && $pengajuan->user_id !== $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Anda hanya dapat membatalkan pengajuan milik Anda sendiri.',
            ], 403);
        }

        // Cek status yang diperbolehkan batal (termasuk draft & revisi)
        $cancellableStatuses = ['draft', 'diajukan', 'pending', 'menunggu_verifikasi', 'revisi'];
        if (!in_array(strtolower($pengajuan->status), $cancellableStatuses) && !in_array($user->role_id, [1, 2])) {
            return response()->json([
                'success' => false,
                'message' => 'Pengajuan tidak dapat dibatalkan karena sudah dalam proses verifikasi atau disetujui.',
            ], 422);
        }

        $validated = $request->validate([
            'alasan_pembatalan' => 'required|string|min:3|max:1000',
        ]);

        $pengajuan->update([
            'status'            => 'dibatalkan',
            'alasan_pembatalan' => $validated['alasan_pembatalan'],
            'cancelled_by'      => $user->id,
            'cancelled_at'      => Carbon::now('Asia/Jakarta'),
        ]);

        // Catat ke PengajuanRevisionLog
        PengajuanRevisionLog::create([
            'pengajuan_id' => $pengajuan->id,
            'revised_by'   => $user->id,
            'revised_at'   => Carbon::now('Asia/Jakarta'),
            'action_type'  => 'batal',
            'diff_json'    => null,
            'catatan'      => 'Pengajuan dibatalkan: ' . $validated['alasan_pembatalan'],
        ]);

        // Catat admin/user activity log
        DB::table('admin_activity_logs')->insert([
            'user_id'     => $user->id,
            'action'      => 'cancel_pengajuan',
            'description' => "Pengajuan #{$pengajuan->id} dibatalkan oleh {$user->name}",
            'details'     => json_encode(['alasan' => $validated['alasan_pembatalan']]),
            'ip_address'  => $request->ip(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        return response()->json([
            'success'   => true,
            'message'   => 'Pengajuan berhasil dibatalkan.',
            'pengajuan' => $pengajuan->load(['items.barang', 'user']),
        ]);
    }

    /**
     * DELETE /api/pengajuan/{pengajuan}
     * Soft delete pengajuan (hanya draft oleh user, atau rejected/cancelled oleh admin/superadmin)
     */
    public function destroy(Request $request, $id)
    {
        $pengajuan = Pengajuan::withTrashed()->findOrFail($id);
        $user = Auth::user();

        // Validasi aturan hapus
        $isSuperAdmin = ($user->role_id === 1 || ($user->role && $user->role->name === 'superadmin'));
        $isAdmin = ($user->role_id === 2 || ($user->role && $user->role->name === 'admin'));
        $isOwner = ($pengajuan->user_id === $user->id);

        if (!$isSuperAdmin && !$isAdmin && !$isOwner) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak memiliki hak akses untuk menghapus pengajuan ini.',
            ], 403);
        }

        // Jika user biasa: hanya boleh hapus yang berstatus draft atau dibatalkan miliknya
        if ($user->role_id === 3 && !in_array(strtolower($pengajuan->status), ['draft', 'dibatalkan', 'ditolak'])) {
            return response()->json([
                'success' => false,
                'message' => 'Hanya pengajuan yang dibatalkan atau ditolak yang dapat dihapus.',
            ], 422);
        }

        // Superadmin memiliki hak force delete di segala status
        $isForce = $isSuperAdmin && ($request->boolean('force') || $request->input('force') === 'true' || $request->input('force') === '1');

        DB::transaction(function () use ($pengajuan, $user, $request, $id, $isForce) {
            if ($isForce) {
                // Hapus lampiran
                if (method_exists($pengajuan, 'lampirans')) {
                    $pengajuan->lampirans()->delete();
                }
                // Hapus logs revisi
                if (method_exists($pengajuan, 'revisionLogs')) {
                    $pengajuan->revisionLogs()->delete();
                }
                // Hapus pengambilan barangs dan itemsnya jika ada
                if (method_exists($pengajuan, 'pengambilans')) {
                    foreach ($pengajuan->pengambilans as $p) {
                        if (method_exists($p, 'items')) {
                            $p->items()->delete();
                        }
                        $p->delete();
                    }
                }
                $pengajuan->items()->forceDelete();
                $pengajuan->forceDelete();
            } else {
                $pengajuan->items()->delete();
                $pengajuan->delete();
            }

            // Catat log
            DB::table('admin_activity_logs')->insert([
                'user_id'     => $user->id,
                'action'      => 'delete_pengajuan',
                'description' => "Pengajuan #{$id} berhasil dihapus " . ($isForce ? "(force delete)" : "(soft delete)") . " oleh {$user->name}",
                'details'     => json_encode(['pengajuan_id' => $id, 'force' => $isForce]),
                'ip_address'  => $request->ip(),
                'created_at'  => now(),
                'updated_at'  => now(),
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Pengajuan berhasil dihapus dari sistem.',
        ]);
    }

    /**
     * GET /api/pengajuan/trashed
     * Melihat pengajuan yang dihapus (Trash / Soft Deleted)
     */
    public function trashed(Request $request)
    {
        $trashed = Pengajuan::onlyTrashed()
            ->with(['items.barang', 'user'])
            ->orderBy('deleted_at', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'data'    => $trashed,
        ]);
    }

    /**
     * PATCH /api/pengajuan/{id}/restore
     * Memulihkan pengajuan yang dihapus
     */
    public function restore(Request $request, $id)
    {
        $pengajuan = Pengajuan::onlyTrashed()->findOrFail($id);
        $pengajuan->restore();
        PengajuanItem::onlyTrashed()->where('pengajuan_id', $id)->restore();

        return response()->json([
            'success' => true,
            'message' => 'Pengajuan berhasil dipulihkan.',
            'pengajuan' => $pengajuan,
        ]);
    }

    /**
     * POST /api/pengajuan/{pengajuan}/lampiran
     * Unggah file/dokumen lampiran secara manual
     */
    public function uploadLampiran(Request $request, $id)
    {
        $pengajuan = Pengajuan::findOrFail($id);
        $user = Auth::user();

        // Ownership check: user biasa hanya boleh upload lampiran pengajuan miliknya sendiri
        if ($user && $user->isUser() && $pengajuan->user_id !== $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak memiliki hak untuk mengunggah lampiran pada pengajuan ini.',
            ], 403);
        }

        $validated = $request->validate([
            'file'       => 'required|file|mimes:pdf,png,jpg,jpeg,xlsx,docx|mimetypes:application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document|max:10240',
            'kategori'   => 'nullable|string|in:nota,foto_fisik,lampiran_pengajuan,serah_terima',
            'keterangan' => 'nullable|string|max:255',
        ]);

        $file = $request->file('file');
        $originalName = $file->getClientOriginalName();
        $ext = $file->getClientOriginalExtension();
        $fileSize = $file->getSize();
        $mimeType = $file->getMimeType();

        $uniqueName = 'lampiran_' . time() . '_' . Str::random(8) . '.' . $ext;
        $path = $file->storeAs('lampiran_pengajuan', $uniqueName, 'local');

        $lampiran = PengajuanLampiran::create([
            'pengajuan_id' => $pengajuan->id,
            'user_id'      => $user ? $user->id : null,
            'file_name'    => $originalName,
            'file_path'    => $path,
            'file_type'    => $mimeType,
            'file_size'    => $fileSize,
            'kategori'     => $validated['kategori'] ?? 'lampiran_pengajuan',
            'keterangan'   => $validated['keterangan'] ?? null,
        ]);

        return response()->json([
            'success'  => true,
            'message'  => 'File berhasil diunggah.',
            'lampiran' => $lampiran,
        ], 201);
    }

    /**
     * GET /api/pengajuan/{pengajuan}/lampiran
     */
    public function getLampirans($id)
    {
        $pengajuan = Pengajuan::findOrFail($id);
        $user = Auth::user();

        // Ownership check: user biasa hanya boleh melihat lampiran pengajuan miliknya sendiri
        if ($user && $user->isUser() && $pengajuan->user_id !== $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized.',
            ], 403);
        }

        $lampirans = PengajuanLampiran::with('user')
            ->where('pengajuan_id', $id)
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'data'    => $lampirans,
        ]);
    }

    /**
     * GET /api/lampiran/{id}/download
     * Unduh file lampiran dengan proteksi autentikasi, ownership check, dan audit log
     */
    public function downloadLampiran(Request $request, $id)
    {
        $lampiran = PengajuanLampiran::with('pengajuan')->findOrFail($id);
        $user = Auth::user();

        // Ownership check: user biasa hanya bisa download file miliknya sendiri
        if ($user && ($user->isUser() || $user->role_id === 3)) {
            $isOwner = ($lampiran->user_id === $user->id) ||
                       ($lampiran->pengajuan && $lampiran->pengajuan->user_id === $user->id);
            if (!$isOwner) {
                return response()->json([
                    'success' => false,
                    'message' => 'Anda tidak memiliki akses untuk mengunduh file ini.',
                ], 403);
            }
        }

        // Cek file exists di storage (cek disk private/local lebih dulu, fallback ke public untuk file lama)
        $disk = Storage::disk('local')->exists($lampiran->file_path)
            ? 'local'
            : (Storage::disk('public')->exists($lampiran->file_path) ? 'public' : null);

        if (!$disk) {
            return response()->json([
                'success' => false,
                'message' => 'File "' . $lampiran->file_name . '" tidak ditemukan di server. Kemungkinan file telah dipindahkan atau dihapus dari storage.',
            ], 404);
        }

        $fullPath = Storage::disk($disk)->path($lampiran->file_path);

        // Cek file tidak kosong / rusak
        if (!is_readable($fullPath) || filesize($fullPath) === 0) {
            return response()->json([
                'success' => false,
                'message' => 'File "' . $lampiran->file_name . '" tidak dapat dibaca atau rusak. Silakan hubungi admin.',
            ], 422);
        }

        // Audit log: catat setiap download
        DB::table('admin_activity_logs')->insert([
            'user_id'     => $user->id,
            'action'      => 'download_lampiran',
            'description' => "Download file \"{$lampiran->file_name}\" (lampiran #{$lampiran->id}) oleh {$user->name}",
            'details'     => json_encode([
                'lampiran_id'  => $lampiran->id,
                'pengajuan_id' => $lampiran->pengajuan_id,
                'file_name'    => $lampiran->file_name,
                'file_size'    => $lampiran->file_size,
            ]),
            'ip_address'  => $request->ip(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        return response()->download($fullPath, $lampiran->file_name);
    }

    /**
     * DELETE /api/lampiran/{id}
     */
    public function deleteLampiran(Request $request, $id)
    {
        $lampiran = PengajuanLampiran::findOrFail($id);
        $user = Auth::user();

        if ($user && ($user->isUser() || $user->role_id === 3) && $lampiran->user_id !== $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized.',
            ], 403);
        }

        if (Storage::disk('local')->exists($lampiran->file_path)) {
            Storage::disk('local')->delete($lampiran->file_path);
        }
        if (Storage::disk('public')->exists($lampiran->file_path)) {
            Storage::disk('public')->delete($lampiran->file_path);
        }

        $lampiran->delete();

        return response()->json([
            'success' => true,
            'message' => 'File lampiran berhasil dihapus.',
        ]);
    }

    /**
     * GET /api/pengajuan/template-export
     * Generate & Download template Excel (.xlsx) pengajuan dengan data sisa stok real-time otomatis,
     * formula excel tertanam, dan proteksi cell read-only.
     */
    public function exportTemplate(Request $request)
    {
        $userId = $request->user()?->id ?? $request->query('user_id');
        $filename = 'Template_Pengajuan_ATK_' . date('Ymd_His') . '.xlsx';
        return Excel::download(new TemplatePengajuanExport($userId), $filename);
    }

    /**
     * GET /api/pengajuan/{pengajuan}/pdf/bukti
     * Unduh bukti pengajuan (PDF) untuk user sendiri atau admin/superadmin.
     */
    public function downloadBuktiPdf(Request $request, $id)
    {
        $pengajuan = Pengajuan::findOrFail($id);
        $user = Auth::user();

        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        if ((int) $user->role_id === 3 && $pengajuan->user_id !== $user->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $pengajuan->load([
            'items.barang',
            'verifiedBy',
            'approvedBy',
        ]);

        $pdf = Pdf::loadView('pdf.pengajuan', compact('pengajuan'));

        return $pdf->stream('Bukti-Pengajuan-' . $pengajuan->id . '.pdf');
    }
}
