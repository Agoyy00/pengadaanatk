<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Laporan Data ATK Real Hasil Klaim</title>
    <style>
        @page {
            margin: 12mm 12mm 15mm 12mm;
        }
        body {
            font-family: Arial, Helvetica, sans-serif;
            font-size: 9.5px;
            color: #1e293b;
            line-height: 1.35;
            margin: 0;
            padding: 0;
        }
        .header-container {
            border-bottom: 2px solid #005826;
            padding-bottom: 8px;
            margin-bottom: 12px;
            position: relative;
        }
        .header-title-box {
            text-align: center;
        }
        .header-title-box h1 {
            margin: 0;
            font-size: 15px;
            font-weight: 800;
            color: #005826;
            letter-spacing: 0.5px;
            text-transform: uppercase;
        }
        .header-title-box h2 {
            margin: 3px 0 0 0;
            font-size: 12px;
            font-weight: 700;
            color: #0f172a;
            text-transform: uppercase;
        }
        .header-title-box p {
            margin: 2px 0 0 0;
            font-size: 9px;
            color: #64748b;
        }
        .meta-box {
            background-color: #f8fafc;
            border: 1px solid #cbd5e1;
            border-radius: 4px;
            padding: 6px 10px;
            margin-bottom: 12px;
        }
        .meta-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
        }
        .meta-table td {
            padding: 2px 0;
            font-size: 9.5px;
            vertical-align: top;
        }
        .meta-label {
            width: 120px;
            font-weight: bold;
            color: #334155;
        }
        .meta-value {
            color: #0f172a;
        }
        .data-table {
            width: 100%;
            table-layout: fixed;
            border-collapse: collapse;
            margin-top: 6px;
            margin-bottom: 15px;
        }
        .data-table th, .data-table td {
            border: 1px solid #94a3b8;
            padding: 4.5px 5px;
            font-size: 8.5px;
            vertical-align: middle;
            word-wrap: break-word;
            overflow-wrap: break-word;
            box-sizing: border-box;
        }
        .data-table th {
            background-color: #005826;
            color: #ffffff;
            font-weight: bold;
            text-align: center;
            text-transform: uppercase;
            font-size: 8.5px;
            letter-spacing: 0.2px;
        }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .text-left { text-align: left; }
        .summary-row {
            background-color: #f1f5f9;
            font-weight: bold;
        }
        .footer-note {
            margin-top: 15px;
            border-top: 1px dashed #cbd5e1;
            padding-top: 6px;
            font-size: 8.5px;
            color: #64748b;
            text-align: center;
            font-style: italic;
        }
    </style>
</head>
<body>
    <!-- KOP DOKUMEN -->
    <div class="header-container">
        <div class="header-title-box">
            <h1>UNIVERSITAS YARSI</h1>
            <h2>Laporan Inventaris Data ATK Real Hasil Klaim</h2>
            <p>Sistem Pengelolaan & Pengadaan Alat Tulis Kantor (YAS WEB) &bull; Dokumen Resmi Terverifikasi</p>
        </div>
    </div>

    <!-- METADATA LAPORAN -->
    <div class="meta-box">
        <table class="meta-table">
            <tr>
                <td class="meta-label">Unit / Bagian</td>
                <td class="meta-value">: <strong>{{ $unit }}</strong></td>
                <td class="meta-label" style="text-align: right; padding-right: 8px;">Tanggal Cetak :</td>
                <td class="meta-value" style="width: 150px;">{{ $tanggal_cetak }}</td>
            </tr>
            <tr>
                <td class="meta-label">Total Jenis Barang</td>
                <td class="meta-value">: {{ $total_items }} Item</td>
                <td class="meta-label" style="text-align: right; padding-right: 8px;">Total Kuantitas :</td>
                <td class="meta-value"><strong>{{ number_format($total_kuantitas, 0, ',', '.') }} Fisik</strong></td>
            </tr>
            <tr>
                <td class="meta-label">Petugas / Pemohon</td>
                <td class="meta-value">: {{ $user->name }}</td>
                <td class="meta-label" style="text-align: right; padding-right: 8px;">Status :</td>
                <td class="meta-value">Terverifikasi</td>
            </tr>
        </table>
    </div>

    <!-- TABEL DATA ATK -->
    <table class="data-table">
        <thead>
            <tr>
                <th style="width: 4%;">No</th>
                @if($is_superadmin)
                <th style="width: 13%;">Unit</th>
                @endif
                <th style="width: {{ $is_superadmin ? '9%' : '10%' }};">Kode</th>
                <th style="width: {{ $is_superadmin ? '24%' : '30%' }};">Nama Barang</th>
                <th style="width: {{ $is_superadmin ? '13%' : '15%' }};">Kategori</th>
                <th style="width: {{ $is_superadmin ? '6%' : '7%' }};">Satuan</th>
                <th style="width: {{ $is_superadmin ? '8%' : '9%' }};">Stok Terverifikasi</th>
                <th style="width: {{ $is_superadmin ? '9%' : '11%' }};">Klaim Terakhir</th>
                <th style="width: {{ $is_superadmin ? '14%' : '14%' }};">Keterangan</th>
            </tr>
        </thead>
        <tbody>
            @forelse($items as $idx => $item)
            <tr>
                <td class="text-center">{{ $idx + 1 }}</td>
                @if($is_superadmin)
                <td class="text-left" style="font-weight: 600;">{{ $item['unit'] }}</td>
                @endif
                <td class="text-center" style="font-family: monospace; font-weight: 600;">{{ $item['kode_barang'] }}</td>
                <td class="text-left" style="font-weight: 600; color: #0f172a;">{{ $item['nama_barang'] }}</td>
                <td class="text-left" style="color: #475569;">{{ $item['kategori'] }}</td>
                <td class="text-center">{{ $item['satuan'] }}</td>
                <td class="text-center" style="font-weight: 700; color: #005826;">{{ number_format($item['stok_terverifikasi_klaim'], 0, ',', '.') }}</td>
                <td class="text-center" style="font-size: 8px;">{{ $item['tanggal_klaim_format'] }}</td>
                <td class="text-left" style="font-size: 8px; color: #475569;">{{ $item['keterangan'] }}</td>
            </tr>
            @empty
            <tr>
                <td colspan="{{ $is_superadmin ? '9' : '8' }}" class="text-center" style="padding: 16px; color: #64748b;">
                    Belum ada data barang ATK yang berstatus berhasil diklaim untuk unit ini.
                </td>
            </tr>
            @endforelse
        </tbody>
        @if(count($items) > 0)
        <tfoot>
            <tr class="summary-row">
                <td colspan="{{ $is_superadmin ? '6' : '5' }}" class="text-right" style="padding-right: 10px;">TOTAL KUANTITAS KLAIM:</td>
                <td class="text-center" style="color: #005826; font-size: 9.5px;">{{ number_format($total_kuantitas, 0, ',', '.') }}</td>
                <td colspan="2" class="text-center">-</td>
            </tr>
        </tfoot>
        @endif
    </table>

    <!-- FOOTER NOTE -->
    <div class="footer-note">
        Dokumen ini diterbitkan secara otomatis melalui Sistem Pengadaan & Pengelolaan ATK Universitas YARSI. Sah dan valid tanpa cap basah.
    </div>
</body>
</html>
