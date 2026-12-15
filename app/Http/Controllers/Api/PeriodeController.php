<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Periode;
use App\Models\Pengajuan;
use App\Models\StockOpname;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class PeriodeController extends Controller
{
    /**
     * Admin menyimpan / mengubah periode.
     * Frontend kirim: tahun_akademik, mulai (datetime-local), selesai (datetime-local)
     */
    public function storeOrUpdate(Request $request)
    {
        if ($request->filled('id')) {
            return $this->update($request, $request->input('id'));
        }
        $validated = $request->validate([
            'tahun_akademik' => 'required',
            'jenis_periode'  => 'nullable|string',
            'mulai'          => 'required|date',
            'selesai'        => 'required|date|after:mulai',
        ], [
            'tahun_akademik.required' => 'Tahun akademik wajib diisi.',
            'mulai.required'          => 'Tanggal mulai pengajuan wajib diisi.',
            'mulai.date'              => 'Format tanggal mulai pengajuan tidak valid.',
            'selesai.required'        => 'Tanggal berakhir / deadline wajib diisi.',
            'selesai.date'            => 'Format tanggal berakhir / deadline tidak valid.',
            'selesai.after'           => 'Tanggal berakhir / deadline harus setelah tanggal mulai pengajuan.',
        ]);

        // Pakai timezone Jakarta biar jamnya sama dengan yang dipilih di browser
        $mulai   = Carbon::parse($validated['mulai'], 'Asia/Jakarta');
        $selesai = Carbon::parse($validated['selesai'], 'Asia/Jakarta');

        $tahunAkademik = $validated['tahun_akademik'];
        $jenisPeriode  = $validated['jenis_periode'] ?? 'Periode Pengajuan';

        // Hitung apakah SEKARANG sudah masuk range (info saja)
        $now       = Carbon::now('Asia/Jakarta');
        $isOpenNow = $now->between($mulai, $selesai);

        // Update or create per tahun akademik & jenis_periode
        $periode = Periode::updateOrCreate(
            [
                'tahun_akademik' => $tahunAkademik,
                'jenis_periode'  => $jenisPeriode,
            ],
            [
                'mulai'   => $mulai,
                'selesai' => $selesai,
                'is_open' => $isOpenNow,
            ]
        );

        // LOG ACTIVITY
        \Illuminate\Support\Facades\DB::table('admin_activity_logs')->insert([
            'user_id'     => \Illuminate\Support\Facades\Auth::id() ?? $request->input('user_id') ?? 1, // Default fallback if not auth
            'action'      => 'atur_periode',
            'description' => "Admin mengatur Periode Akademik [{$tahunAkademik}]",
            'details'     => json_encode(['mulai' => $mulai, 'selesai' => $selesai]),
            'ip_address'  => $request->ip(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => $isOpenNow
                ? 'Periode berhasil disimpan. Saat ini pengajuan SEDANG DIBUKA.'
                : 'Periode berhasil disimpan. Saat ini pengajuan BELUM dibuka / sudah ditutup.',
            'periode' => $periode,
        ]);
    }

    /**
     * Super Admin memperbarui / memperpanjang periode yang sudah ada berdasarkan ID.
     * Menggunakan query UPDATE langsung ke ID tersebut tanpa membuat baris baru.
     */
    public function update(Request $request, $id)
    {
        $periode = Periode::findOrFail($id);

        $validated = $request->validate([
            'tahun_akademik' => 'required|string',
            'jenis_periode'  => 'nullable|string',
            'mulai'          => 'required|date',
            'selesai'        => 'required|date|after_or_equal:mulai',
        ], [
            'tahun_akademik.required' => 'Nama / Tahun akademik periode wajib diisi.',
            'mulai.required'          => 'Tanggal mulai periode wajib diisi.',
            'mulai.date'              => 'Format tanggal mulai tidak valid.',
            'selesai.required'        => 'Tanggal berakhir / deadline wajib diisi.',
            'selesai.date'            => 'Format tanggal berakhir / deadline tidak valid.',
            'selesai.after_or_equal'  => 'Tanggal akhir tidak boleh lebih awal dari tanggal mulai.',
        ]);

        $mulai   = Carbon::parse($validated['mulai'], 'Asia/Jakarta');
        $selesai = Carbon::parse($validated['selesai'], 'Asia/Jakarta');

        if ($selesai->lt($mulai)) {
            return response()->json([
                'success' => false,
                'message' => 'Tanggal akhir tidak boleh lebih awal dari tanggal mulai.',
                'errors'  => [
                    'selesai' => ['Tanggal akhir tidak boleh lebih awal dari tanggal mulai.']
                ]
            ], 422);
        }

        $now       = Carbon::now('Asia/Jakarta');
        $isOpenNow = $now->between($mulai, $selesai);

        $oldTahun = $periode->tahun_akademik;
        $newTahun = trim($validated['tahun_akademik']);

        // Pastikan proses simpan melakukan query UPDATE ke database berdasarkan ID Periode
        $periode->tahun_akademik = $newTahun;
        if ($request->has('jenis_periode') && !empty($validated['jenis_periode'])) {
            $periode->jenis_periode = $validated['jenis_periode'];
        }
        $periode->mulai   = $mulai;
        $periode->selesai = $selesai;
        $periode->is_open = $isOpenNow;
        $periode->save();

        // Jika nama / tahun akademik diperbaiki, sinkronkan relasi data agar tidak terputus
        if ($oldTahun !== $newTahun) {
            Pengajuan::where('tahun_akademik', $oldTahun)->update(['tahun_akademik' => $newTahun]);
            if (\Illuminate\Support\Facades\Schema::hasColumn('stock_opnames', 'tahun_akademik')) {
                StockOpname::where('tahun_akademik', $oldTahun)->update(['tahun_akademik' => $newTahun]);
            }
            User::where('unit_tahun_akademik', $oldTahun)->update(['unit_tahun_akademik' => $newTahun]);
        }

        // LOG ACTIVITY
        DB::table('admin_activity_logs')->insert([
            'user_id'     => Auth::id() ?? $request->input('user_id') ?? 1,
            'action'      => 'update_periode',
            'description' => "Admin memperbarui Periode [ID: {$periode->id}] - {$newTahun}",
            'details'     => json_encode([
                'id'             => $periode->id,
                'tahun_akademik' => $newTahun,
                'mulai'          => $mulai->toDateTimeString(),
                'selesai'        => $selesai->toDateTimeString(),
                'jenis_periode'  => $periode->jenis_periode,
                'is_open'        => $isOpenNow,
            ]),
            'ip_address'  => $request->ip(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => $isOpenNow
                ? 'Periode berhasil diperbarui. Saat ini pengajuan SEDANG DIBUKA.'
                : 'Periode berhasil diperbarui. Status: ' . ($now->lt($mulai) ? 'Akan Datang' : 'Sudah Ditutup') . '.',
            'periode' => $periode,
        ]);
    }

    /**
     * Dipakai Pengajuan.jsx (User) & DashboardAdmin.jsx
     * untuk cek periode AKTIF atau YANG AKAN DATANG.
     * Periode yang SUDAH LEWAT tidak dikirim lagi.
     */
    public function active(Request $request)
    {
        $now = Carbon::now('Asia/Jakarta');
        $jenis = $request->query('jenis');

        // 1. Prioritaskan mencari periode yang sedang aktif saat ini (mulai <= now dan selesai >= now)
        $query = Periode::where('mulai', '<=', $now)
            ->where('selesai', '>=', $now);

        if ($jenis === 'stock_opname') {
            $query->where('jenis_periode', 'like', '%Stock Opname%');
        } elseif ($jenis === 'pengajuan') {
            $query->where(function ($q) {
                $q->whereNull('jenis_periode')
                  ->orWhere('jenis_periode', 'Periode Pengajuan')
                  ->orWhere('jenis_periode', 'not like', '%Stock Opname%');
            });
        }

        $periode = $query->orderByDesc('mulai')->first();

        // 2. Jika tidak ada yang sedang aktif, cari yang akan datang (belum mulai)
        if (!$periode) {
            $upcomingQuery = Periode::where('mulai', '>', $now);
            if ($jenis === 'stock_opname') {
                $upcomingQuery->where('jenis_periode', 'like', '%Stock Opname%');
            } elseif ($jenis === 'pengajuan') {
                $upcomingQuery->where(function ($q) {
                    $q->whereNull('jenis_periode')
                      ->orWhere('jenis_periode', 'Periode Pengajuan')
                      ->orWhere('jenis_periode', 'not like', '%Stock Opname%');
                });
            }
            $periode = $upcomingQuery->orderBy('mulai')->first();
        }

        if (!$periode) {
            // semua periode sudah lewat → tidak ada yang ditampilkan
            return response()->json([
                'is_open' => false,
                'message' => 'Saat ini tidak ada periode pengajuan aktif maupun yang akan datang.',
                'periode' => null,
            ]);
        }

        // Hitung dinamis: sekarang lagi di dalam range atau belum
        $isOpen     = $now->between($periode->mulai, $periode->selesai);
        $belumMulai = $now->lt($periode->mulai);

        if ($isOpen) {
            $message = 'Periode pengajuan SEDANG DIBUKA sampai ' .
                $periode->selesai->format('d/m/Y H:i');
        } elseif ($belumMulai) {
            $message = 'Periode pengajuan AKAN DIBUKA pada ' .
                $periode->mulai->format('d/m/Y H:i') .
                ' dan ditutup pada ' .
                $periode->selesai->format('d/m/Y H:i');
        } else {
            // backup, mestinya nggak kesini karena selesai >= now
            $message = 'Saat ini tidak ada periode pengajuan aktif.';
        }

        // Sinkronkan kolom is_open di DB agar selalu up-to-date
        if ($periode->is_open !== $isOpen) {
            $periode->is_open = $isOpen;
            $periode->save();
        }

        return response()->json([
            'is_open'  => $isOpen,   // INI yang dipakai Pengajuan.jsx dan DashboardAdmin.jsx
            'message'  => $message,  // teks siap tampil
            'periode'  => $periode,  // detail periode
        ]);
    }

    /**
     * Opsional: lihat periode terakhir
     */
    public function index()
    {
        $periodes = Periode::orderByDesc('created_at')->get();

        return response()->json([
            'success' => true,
            'data'    => $periodes,
        ]);
    }

    /**
     * Hapus periode (kalau jadwal salah)
     */
    public function destroy(Periode $periode)
    {
        $periode->delete();

        return response()->json([
            'success' => true,
            'message' => 'Periode berhasil dihapus.',
        ]);
    }
}
