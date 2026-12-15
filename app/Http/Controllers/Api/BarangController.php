<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Barang;
use App\Models\BarangAuditLog;
use Illuminate\Http\Request;
use App\Imports\BarangATKImport;
use Maatwebsite\Excel\Facades\Excel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use PhpOffice\PhpSpreadsheet\Settings;
use Maatwebsite\Excel\Excel as ExcelReader;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Writer\Csv;

use App\Models\BarangSatuan;

class BarangController extends Controller
{
    private function normalizeKode(string $kode): string
    {
        $kode = trim($kode);
        $kode = strtoupper($kode);
        $kode = preg_replace('/\s+/', '', $kode);
        return $kode;
    }

    private function normalizeNama(string $nama): string
    {
        $nama = trim($nama);
        $nama = preg_replace('/\s+/', ' ', $nama);
        return $nama;
    }

    private function normalizeSatuan(string $satuan): string
    {
        $satuan = trim($satuan);
        $satuan = preg_replace('/\s+/', ' ', $satuan);
        // Capitalize first letter of each word (Title Case): e.g. "dus" -> "Dus", "rim" -> "Rim"
        return ucwords(strtolower($satuan));
    }

    private function writeLog(?int $barangId, ?int $userId, string $action, $oldData, $newData): void
    {
        BarangAuditLog::create([
            'barang_id' => $barangId,
            'user_id'   => $userId,
            'action'    => $action,
            'old_data'  => $oldData,
            'new_data'  => $newData,
        ]);
    }

    // GET /api/barang?q=
    public function index(Request $request)
    {
        $q = $request->q;

        $barang = Barang::with('satuans')
            ->where(function ($query) use ($q) {
                if ($q) {
                    $query->where('nama', 'like', "%$q%")
                          ->orWhere('kode', 'like', "%$q%")
                          ->orWhere('satuan', 'like', "%$q%");
                }
            })
            ->get()
            ->map(function ($b) {
                return [
                    'id' => $b->id,
                    'nama' => $b->nama,
                    'kode' => $b->kode,
                    'stok' => $b->stok,
                    'satuan' => $this->normalizeSatuan($b->satuan ?? ''),
                    'harga_satuan' => $b->harga_satuan,
                    'satuans' => $b->satuans,
                    'foto' => $b->gambar
                    ? '/storage/barang/' . $b->gambar
                    : null,
                ];  
            });

        return response()->json($barang);
    }

    public function show(Barang $barang)
    {
        $barang->satuan = $this->normalizeSatuan($barang->satuan ?? '');
        $barang->load('satuans');
        return response()->json($barang);
    }

    // ✅ GET /api/barang/{barang}/logs
    public function logs(Barang $barang)
    {
        $logs = BarangAuditLog::with(['user:id,name,role'])
            ->where('barang_id', $barang->id)
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'barang'  => $barang,
            'logs'    => $logs,
        ]);
    }

    // POST /api/barang
    public function store(Request $request)
    {
        $validated = $request->validate([
            'actor_user_id' => 'nullable|exists:users,id',
            'nama'          => 'required|string|max:255',
            'kode'          => 'required|string|max:50',
            'satuan'        => 'required|string|max:50',
            'harga_satuan'  => 'nullable|integer|min:0|max:1000000000',
            'gambar'        => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
        ]);

        $actorUserId = $request->user()?->id ?? (int)($validated['actor_user_id'] ?? 1);
        $nama   = $this->normalizeNama($validated['nama']);
        $kode   = $this->normalizeKode($validated['kode']);
        $satuan = $this->normalizeSatuan($validated['satuan']);
        $harga  = $validated['harga_satuan'] ?? 0;

        $existsKode = Barang::whereRaw('LOWER(kode) = ?', [strtolower($kode)])->exists();
        if ($existsKode) {
            return response()->json(['success' => false, 'message' => 'Kode barang sudah digunakan.'], 422);
        }

        $existsNama = Barang::whereRaw('LOWER(nama) = ?', [strtolower($nama)])
            ->exists();

        if ($existsNama) {
            return response()->json(['success' => false, 'message' => 'Barang dengan nama yang sama sudah ada.'], 422);
        }

        $barang = Barang::create([
            'nama'        => $nama,
            'kode'        => $kode,
            'satuan'      => $satuan,
            'harga_satuan'=> $harga,
        ]);

        // LOG ACTIVITY
        \Illuminate\Support\Facades\DB::table('admin_activity_logs')->insert([
            'user_id'     => $actorUserId,
            'action'      => 'barang_create',
            'description' => "Admin melakukan aksi [CREATE] pada Barang: {$barang->nama}",
            'details'     => json_encode(['id' => $barang->id, 'nama' => $barang->nama, 'kode' => $barang->kode]),
            'ip_address'  => $request->ip(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);

        if ($request->hasFile('gambar')) {
            $file = $request->file('gambar');
            $filename = time().'_'.uniqid().'.'.$file->getClientOriginalExtension();

            Storage::disk('public')->putFileAs(
                'barang',
                $file,
                $filename
            );

            $barang->gambar = $filename;
            $barang->save();
        }

        $this->writeLog($barang->id, $actorUserId, 'create', null, $barang->toArray());

        return response()->json([
            'success' => true,
            'message' => 'Barang berhasil ditambahkan.',
            'barang'  => $barang,
        ]);
    }

    // PATCH /api/barang/{barang}
    public function update(Request $request, Barang $barang)
    {
        $validated = $request->validate([
            'actor_user_id' => 'nullable|exists:users,id',
            'nama'          => 'required|string|max:255',
            'kode'          => 'required|string|max:50',
            'satuan'        => 'required|string|max:50',
            'harga_satuan'  => 'nullable|integer|min:0|max:1000000000',
            'gambar'        => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
        ]);

        $actorUserId = $request->user()?->id ?? (int)($validated['actor_user_id'] ?? 1);
        $old = $barang->toArray();

        $nama   = $this->normalizeNama($validated['nama']);
        $kode   = $this->normalizeKode($validated['kode']);
        $satuan = $this->normalizeSatuan($validated['satuan']);
        $harga  = $validated['harga_satuan'] ?? $barang->harga_satuan;

        $existsKode = Barang::whereRaw('LOWER(kode) = ?', [strtolower($kode)])
            ->where('id', '!=', $barang->id)
            ->exists();
        if ($existsKode) {
            return response()->json(['success' => false, 'message' => 'Kode barang sudah digunakan oleh barang lain.'], 422);
        }

        $existsNama = Barang::whereRaw('LOWER(nama) = ?', [strtolower($nama)])
            ->where('id', '!=', $barang->id)
            ->exists();
        if ($existsNama) {
            return response()->json(['success' => false, 'message' => 'Nama barang duplikat dengan barang lain.'], 422);
        }

        $barang->nama = $nama;
        $barang->kode = $kode;
        $barang->satuan = $satuan;
        $barang->harga_satuan = $harga;
        $barang->save();

        if ($request->hasFile('gambar')) {
    // hapus gambar lama
            if ($barang->gambar && Storage::disk('public')->exists('barang/' . $barang->gambar)) {
                Storage::disk('public')->delete('barang/' . $barang->gambar);
            }

            $file = $request->file('gambar');
            $filename = time() . '_' . uniqid() . '.' . $file->getClientOriginalExtension();
            Storage::disk('public')->putFileAs(
    'barang',
    $file,
    $filename
);


            $barang->gambar = $filename;
            $barang->save();
        }


        // ✅ LOG UPDATE
        $this->writeLog($barang->id, (int)$validated['actor_user_id'], 'update', $old, $barang->toArray());

        return response()->json([
            'success' => true,
            'message' => 'Barang berhasil diperbarui.',
            'barang'  => $barang,
        ]);
    }

    // DELETE /api/barang/{barang}
    public function destroy(Request $request, Barang $barang)
{
    // =========================
    // VALIDASI USER PENGHAPUS
    // =========================
        $actorUserId = $request->user()?->id ?? $request->input('actor_user_id');

        if (!$actorUserId || !\App\Models\User::where('id', $actorUserId)->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'User penghapus tidak valid.'
            ], 422);
        }

    // =========================
    // CEK: BARANG SUDAH DIPAKAI ATAU BELUM
    // =========================
    $dipakai = \Illuminate\Support\Facades\DB::table('pengajuan_items')
        ->where('barang_id', $barang->id)
        ->exists();

    if ($dipakai) {
        return response()->json([
            'success' => false,
            'message' => 'Barang tidak bisa dihapus karena sudah digunakan dalam pengajuan.'
        ], 409);
    }

    // =========================
    // SIMPAN DATA LAMA (UNTUK LOG)
    // =========================
    $oldData = $barang->toArray();

    // =========================
    // TULIS LOG DULU (PENTING!)
    // =========================
    \App\Models\BarangAuditLog::create([
        'barang_id' => $barang->id, // MASIH ADA
        'user_id'   => $actorUserId,
        'action'    => 'delete',
        'old_data'  => json_encode($oldData),
        'new_data'  => null,
    ]);

    // =========================
    // BARU HAPUS BARANG
    // =========================
    $barang->delete();
    $this->reindexKodeBarang();

    return response()->json([
        'success' => true,
        'message' => 'Barang berhasil dihapus.'
    ]);
}
    // PATCH /api/barang/{barang}/harga
    public function updateHarga(Request $request, Barang $barang)
    {
        $validated = $request->validate([
            'actor_user_id' => 'nullable|exists:users,id',
            'harga_satuan'  => 'required|integer|min:0|max:1000000000',
        ]);

        $actorUserId = $request->user()?->id ?? (int)($validated['actor_user_id'] ?? 1);
        $old = $barang->toArray();

        $barang->harga_satuan = $validated['harga_satuan'];
        $barang->save();

        // ✅ LOG UPDATE HARGA
        $this->writeLog($barang->id, $actorUserId, 'update_harga', $old, $barang->toArray());

        return response()->json([
            'success' => true,
            'message' => 'Harga barang berhasil diperbarui.',
            'barang'  => $barang,
        ]);
    }

public function importExcel(Request $request)
{
    $request->validate([
        'file' => 'required|file|mimes:csv,txt'
    ]);

    try {

        $file = $request->file('file');
        $handle = fopen($file->getPathname(), 'r');

        if (!$handle) {
            throw new \Exception("File tidak bisa dibuka.");
        }

        // ambil baris pertama untuk detect delimiter
        $firstLine = fgets($handle);

        if (!$firstLine) {
            throw new \Exception("File kosong atau header tidak ditemukan.");
        }

        // daftar delimiter yang mungkin
        $delimiters = [",", ";", "|", "\t"];

        $delimiter = ",";
        $maxCount = 0;

        foreach ($delimiters as $d) {
            $count = count(str_getcsv($firstLine, $d));
            if ($count > $maxCount) {
                $maxCount = $count;
                $delimiter = $d;
            }
        }

        // kembali ke awal file
        rewind($handle);

        // baca header
        $header = fgetcsv($handle, 0, $delimiter);

        if (!$header) {
            throw new \Exception("Header CSV tidak ditemukan.");
        }

        // hapus BOM
        $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', $header[0]);

        // normalisasi header
        $header = array_map(function ($h) {
            $h = strtolower(trim($h));
            $h = str_replace(' ', '_', $h);
            return $h;
        }, $header);

        $userId = auth()->id();

        $lastBarang = Barang::where('kode', 'like', 'ATK-%')
            ->selectRaw("MAX(CAST(SUBSTRING(kode, 5) AS UNSIGNED)) as max_code")
            ->first();

        $nextNumber = ($lastBarang->max_code ?? 0) + 1;

        $imported = 0;

        while (($row = fgetcsv($handle, 0, $delimiter)) !== false) {

            if (count($row) === 0) {
                continue;
            }

            $data = array_combine($header, $row);

            $nama = trim($data['nama_barang'] ?? '');

            if ($nama === '') {
                continue;
            }

            $satuan = $this->normalizeSatuan($data['satuan'] ?? 'Dus');
            $harga = (int) ($data['harga'] ?? 0);

            // Pastikan satuan terdaftar di master opsi
            if (!empty($satuan)) {
                \App\Models\Option::firstOrCreate([
                    'type'  => 'satuan',
                    'value' => $satuan,
                ]);
            }

            $kode = 'ATK-' . str_pad($nextNumber, 3, '0', STR_PAD_LEFT);
            $nextNumber++;

            $barang = Barang::create([
                'kode' => $kode,
                'nama' => $nama,
                'satuan' => $satuan,
                'harga_satuan' => $harga
            ]);

            BarangAuditLog::create([
                'barang_id' => $barang->id,
                'user_id' => $userId,
                'action' => 'import',
                'old_data' => null,
                'new_data' => json_encode($barang->toArray())
            ]);

            $imported++;
        }

        fclose($handle);

        return response()->json([
            'success' => true,
            'message' => "Import berhasil. {$imported} barang ditambahkan."
        ]);

    } catch (\Exception $e) {

        return response()->json([
            'success' => false,
            'message' => $e->getMessage()
        ], 500);
    }
}

    public function bulkDelete(Request $request)
    {
        $validated = $request->validate([
            'ids' => 'required|array',
            'ids.*' => 'integer|exists:barangs,id',
            'actor_user_id' => 'required|exists:users,id',
        ]);

        DB::beginTransaction();
        try {
            $barangs = Barang::whereIn('id', $validated['ids'])->get();

            foreach ($barangs as $barang) {
                $dipakai = DB::table('pengajuan_items')
                    ->where('barang_id', $barang->id)
                    ->exists();

                if ($dipakai) {
                    throw new \Exception("Barang {$barang->nama} sudah digunakan.");
                }

                $this->writeLog(
                    $barang->id,
                    (int)$validated['actor_user_id'],
                    'delete',
                    $barang->toArray(),
                    null
                );

                if ($barang->gambar && Storage::disk('public')->exists('barang/'.$barang->gambar)) {
                    Storage::disk('public')->delete('barang/'.$barang->gambar);
                }

                $barang->delete();
            }

            DB::commit();
            $this->reindexKodeBarang();

            return response()->json([
                'success' => true,
                'message' => 'Barang terpilih berhasil dihapus'
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();

            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 409);
        }
    }

    private function reindexKodeBarang(){
        $barangs = Barang::orderByRaw("CAST(SUBSTRING(kode,5) AS UNSIGNED)")->get();

        $no = 1;

        foreach ($barangs as $barang) {
            $kodeBaru = 'ATK-' . str_pad($no, 3, '0', STR_PAD_LEFT);

            if ($barang->kode !== $kodeBaru) {
                $barang->kode = $kodeBaru;
                $barang->save();
            }

            $no++;
        }
    }

    /**
     * GET /api/barang/{barang}/satuans
     */
    public function getSatuans(Barang $barang)
    {
        return response()->json([
            'success' => true,
            'base_satuan' => $barang->satuan,
            'satuans' => $barang->satuans()->get()
        ]);
    }

    /**
     * POST /api/barang/{barang}/satuans
     */
    public function storeSatuan(Request $request, Barang $barang)
    {
        $validated = $request->validate([
            'nama_satuan'     => 'required|string|max:50',
            'faktor_konversi' => 'required|integer|min:1',
            'keterangan'      => 'nullable|string|max:255',
        ]);

        $satuan = BarangSatuan::create([
            'barang_id'       => $barang->id,
            'nama_satuan'     => $this->normalizeSatuan($validated['nama_satuan']),
            'faktor_konversi' => $validated['faktor_konversi'],
            'keterangan'      => $validated['keterangan'] ?? null,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Satuan konversi berhasil ditambahkan',
            'satuan'  => $satuan,
        ], 201);
    }

    /**
     * DELETE /api/barang-satuans/{id}
     */
    public function destroySatuan(Request $request, $id)
    {
        $satuan = BarangSatuan::findOrFail($id);
        $satuan->delete();

        return response()->json([
            'success' => true,
            'message' => 'Satuan konversi berhasil dihapus',
        ]);
    }
}
