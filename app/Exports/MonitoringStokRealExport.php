<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\FromCollection;
use Maatwebsite\Excel\Concerns\WithTitle;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithColumnWidths;
use Maatwebsite\Excel\Events\AfterSheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use Carbon\Carbon;

class MonitoringStokRealExport implements WithMultipleSheets
{
    protected array $dataPerUnit;
    protected array $unitSummaries;
    protected array $barangAggregates;
    protected ?string $selectedUnit;
    protected string $timestampStr;

    public function __construct(
        array $dataPerUnit,
        array $unitSummaries,
        array $barangAggregates = [],
        ?string $selectedUnit = null
    ) {
        $this->dataPerUnit = $dataPerUnit;
        $this->unitSummaries = $unitSummaries;
        $this->barangAggregates = $barangAggregates;
        $this->selectedUnit = $selectedUnit;
        $this->timestampStr = Carbon::now('Asia/Jakarta')->translatedFormat('d F Y, H:i') . ' WIB';
    }

    public function sheets(): array
    {
        $sheets = [];

        // Sheet 1: Ringkasan Semua Unit (Master Summary)
        $sheets[] = new MonitoringStokRealSummarySheet(
            $this->unitSummaries,
            $this->barangAggregates,
            $this->timestampStr,
            $this->selectedUnit
        );

        // Individual Unit Sheets
        $usedTitles = [];
        foreach ($this->dataPerUnit as $unitName => $items) {
            $sheetTitle = $this->generateUniqueSheetTitle($unitName, $usedTitles);
            $usedTitles[] = $sheetTitle;
            $sheets[] = new MonitoringStokRealUnitSheet($unitName, $sheetTitle, $items, $this->timestampStr);
        }

        return $sheets;
    }

    /**
     * Pastikan nama sheet valid untuk Excel:
     * - Maksimal 31 karakter
     * - Karakter terlarang dibersihkan: \ / ? * : [ ]
     * - Unik antar sheet
     */
    protected function generateUniqueSheetTitle(string $rawTitle, array $existingTitles): string
    {
        $clean = preg_replace('/[\\\\\/\?\*\:\[\]]/', ' ', $rawTitle);
        $clean = trim(preg_replace('/\s+/', ' ', $clean));
        if (empty($clean)) {
            $clean = 'Unit';
        }

        $base = mb_substr($clean, 0, 31);
        $title = $base;
        $counter = 1;

        while (in_array(strtolower($title), array_map('strtolower', $existingTitles), true)) {
            $suffix = " ({$counter})";
            $maxBaseLen = 31 - mb_strlen($suffix);
            $title = mb_substr($base, 0, $maxBaseLen) . $suffix;
            $counter++;
        }

        return $title;
    }
}

/**
 * Sheet 1: Master Summary / Ringkasan Semua Unit
 */
class MonitoringStokRealSummarySheet implements FromCollection, WithTitle, WithEvents, WithColumnWidths
{
    protected array $unitSummaries;
    protected array $barangAggregates;
    protected string $timestampStr;
    protected ?string $selectedUnit;
    protected int $lastRow = 1;

    public function __construct(
        array $unitSummaries,
        array $barangAggregates,
        string $timestampStr,
        ?string $selectedUnit = null
    ) {
        $this->unitSummaries = $unitSummaries;
        $this->barangAggregates = $barangAggregates;
        $this->timestampStr = $timestampStr;
        $this->selectedUnit = $selectedUnit;
    }

    public function title(): string
    {
        return 'Ringkasan Semua Unit';
    }

    public function columnWidths(): array
    {
        return [
            'A' => 6,
            'B' => 30,
            'C' => 18,
            'D' => 16,
            'E' => 18,
            'F' => 22,
            'G' => 22,
            'H' => 18,
            'I' => 18,
            'J' => 18,
        ];
    }

    public function collection()
    {
        $rows = [];

        // Row 1-4: Header block
        $rows[] = ['RINGKASAN MONITORING STOK REAL OPNAME & KLAIM PENGADAAN ATK'];
        $rows[] = ['UNIVERSITAS YARSI - SISTEM PENGADAAN ATK'];
        $rows[] = ['Waktu Cetak: ' . $this->timestampStr . ($this->selectedUnit ? ' | Filter: ' . $this->selectedUnit : ' | Semua Unit / Fakultas')];
        $rows[] = ['']; // Empty row

        // Row 5: Section Title Table 1
        $rows[] = ['REKAPITULASI STATUS & STOK PER FAKULTAS / UNIT'];

        // Row 6: Table Header 1
        $rows[] = [
            'No',
            'Nama Unit / Fakultas',
            'Status Opname',
            'Total Item Terdata',
            'Stok Opname Awal',
            'Stok Masuk (Klaim)',
            'Total Stok Real',
            'Stok Kosong (0)',
            'Stok Kritis (1-5)',
            'Stok Aman (>5)',
        ];

        $no = 1;
        $totItems = 0;
        $totAwal = 0;
        $totKlaim = 0;
        $totReal = 0;
        $totKosong = 0;
        $totKritis = 0;
        $totAman = 0;

        foreach ($this->unitSummaries as $u) {
            $rows[] = [
                $no++,
                $u['unit'],
                $u['status_opname'],
                $u['total_items'],
                $u['total_stok_awal'],
                $u['total_stok_klaim'],
                $u['total_stok_real'],
                $u['total_kosong'],
                $u['total_kritis'],
                $u['total_aman'],
            ];

            $totItems += $u['total_items'];
            $totAwal += $u['total_stok_awal'];
            $totKlaim += $u['total_stok_klaim'];
            $totReal += $u['total_stok_real'];
            $totKosong += $u['total_kosong'];
            $totKritis += $u['total_kritis'];
            $totAman += $u['total_aman'];
        }

        // Summary row for Table 1
        $rows[] = [
            '',
            'TOTAL KESELURUHAN',
            '-',
            $totItems,
            $totAwal,
            $totKlaim,
            $totReal,
            $totKosong,
            $totKritis,
            $totAman,
        ];

        // Section 2: Agregat per Barang jika tersedia
        if (!empty($this->barangAggregates)) {
            $rows[] = [''];
            $rows[] = [''];
            $rows[] = ['AGREGAT TOTAL STOK REAL PER BARANG (SEMUA UNIT)'];
            $rows[] = [
                'No',
                'Kode Barang',
                'Nama Barang',
                'Satuan',
                'Stok Opname Awal',
                'Stok Masuk (Klaim)',
                'Total Stok Real Terkini',
                'Fakultas Stok Kosong',
                'Fakultas Stok Kritis',
                'Status Agregat',
            ];

            $bNo = 1;
            foreach ($this->barangAggregates as $b) {
                $statusAgregat = $b['total_stok_real'] == 0 ? 'Kosong' : ($b['total_stok_real'] <= 10 ? 'Kritis' : 'Aman');
                $rows[] = [
                    $bNo++,
                    $b['kode'],
                    $b['nama'],
                    $b['satuan'],
                    $b['stok_awal'],
                    $b['stok_klaim'],
                    $b['total_stok_real'],
                    $b['unit_kosong_count'] . ' Unit',
                    $b['unit_kritis_count'] . ' Unit',
                    $statusAgregat,
                ];
            }
        }

        $this->lastRow = count($rows);
        return collect($rows);
    }

    public function registerEvents(): array
    {
        return [
            AfterSheet::class => function (AfterSheet $event) {
                $sheet = $event->sheet->getDelegate();

                // Judul Atas
                $sheet->mergeCells('A1:J1');
                $sheet->mergeCells('A2:J2');
                $sheet->mergeCells('A3:J3');

                $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('FF1E3A8A'));
                $sheet->getStyle('A2')->getFont()->setBold(true)->setSize(11)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('FF334155'));
                $sheet->getStyle('A3')->getFont()->setItalic(true)->setSize(9)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('FF64748B'));

                // Header Table 1 (Row 6)
                $sheet->mergeCells('A5:J5');
                $sheet->getStyle('A5')->getFont()->setBold(true)->setSize(11)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('FF0F172A'));

                $sheet->getStyle('A6:J6')->applyFromArray([
                    'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 10],
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '1E40AF']],
                    'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
                ]);
                $sheet->getRowDimension(6)->setRowHeight(26);

                $unitCount = count($this->unitSummaries);
                $table1Start = 7;
                $table1End = $table1Start + $unitCount - 1;
                $totalRow = $table1End + 1;

                // Border Table 1
                $sheet->getStyle("A6:J{$totalRow}")->applyFromArray([
                    'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'CBD5E1']]],
                ]);

                // Alignments Table 1
                for ($r = $table1Start; $r <= $table1End; $r++) {
                    $sheet->getStyle("A{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("B{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);
                    $sheet->getStyle("C{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("D{$r}:J{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                }

                // Total Row Table 1
                $sheet->getStyle("A{$totalRow}:J{$totalRow}")->applyFromArray([
                    'font' => ['bold' => true, 'color' => ['rgb' => '0F172A']],
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'F1F5F9']],
                ]);
                $sheet->getStyle("B{$totalRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);

                // Section 2 if available
                if (!empty($this->barangAggregates)) {
                    $t2TitleRow = $totalRow + 3;
                    $t2HeaderRow = $t2TitleRow + 1;
                    $t2Start = $t2HeaderRow + 1;
                    $t2End = $t2Start + count($this->barangAggregates) - 1;

                    $sheet->mergeCells("A{$t2TitleRow}:J{$t2TitleRow}");
                    $sheet->getStyle("A{$t2TitleRow}")->getFont()->setBold(true)->setSize(11)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('FF0F172A'));

                    $sheet->getStyle("A{$t2HeaderRow}:J{$t2HeaderRow}")->applyFromArray([
                        'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 10],
                        'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '047857']], // Emerald green
                        'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
                    ]);
                    $sheet->getRowDimension($t2HeaderRow)->setRowHeight(26);

                    $sheet->getStyle("A{$t2HeaderRow}:J{$t2End}")->applyFromArray([
                        'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'CBD5E1']]],
                    ]);

                    for ($r = $t2Start; $r <= $t2End; $r++) {
                        $sheet->getStyle("A{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                        $sheet->getStyle("B{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                        $sheet->getStyle("C{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);
                        $sheet->getStyle("D{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                        $sheet->getStyle("E{$r}:G{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                        $sheet->getStyle("H{$r}:J{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    }
                }
            },
        ];
    }
}

/**
 * Sheet 2..N: Data Barang & Stok Real per Unit/Fakultas
 */
class MonitoringStokRealUnitSheet implements FromCollection, WithTitle, WithEvents, WithColumnWidths
{
    protected string $unitName;
    protected string $sheetTitle;
    protected array $items;
    protected string $timestampStr;

    public function __construct(string $unitName, string $sheetTitle, array $items, string $timestampStr)
    {
        $this->unitName = $unitName;
        $this->sheetTitle = $sheetTitle;
        $this->items = $items;
        $this->timestampStr = $timestampStr;
    }

    public function title(): string
    {
        return $this->sheetTitle;
    }

    public function columnWidths(): array
    {
        return [
            'A' => 6,   // No
            'B' => 16,  // Kode Barang
            'C' => 32,  // Nama Barang
            'D' => 12,  // Satuan
            'E' => 18,  // Stok Opname Awal
            'F' => 22,  // Stok Masuk (Klaim)
            'G' => 24,  // Total Stok Real Saat Ini
            'H' => 16,  // Status Stok
            'I' => 22,  // Terakhir Diperbarui
        ];
    }

    public function collection()
    {
        $rows = [];

        // Header info unit
        $totalItems = count($this->items);
        $totalStokReal = array_sum(array_column($this->items, 'total_stok_real'));
        $totalKosong = count(array_filter($this->items, fn($i) => (int)$i['total_stok_real'] === 0));
        $totalKritis = count(array_filter($this->items, fn($i) => (int)$i['total_stok_real'] > 0 && (int)$i['total_stok_real'] <= 5));

        $rows[] = ['LAPORAN MONITORING STOK REAL OPNAME & KLAIM BARANG ATK'];
        $rows[] = ['FAKULTAS / UNIT: ' . mb_strtoupper($this->unitName)];
        $rows[] = ['Waktu Cetak: ' . $this->timestampStr . " | Total Barang Terdata: {$totalItems} | Total Stok Real: {$totalStokReal}"];
        $rows[] = ["Ringkasan Kondisi: {$totalKosong} Barang Kosong, {$totalKritis} Barang Kritis (<= 5)"];
        $rows[] = ['']; // Empty row

        // Row 6: Table Header
        $rows[] = [
            'No',
            'Kode Barang',
            'Nama Barang',
            'Satuan',
            'Stok Opname Awal',
            'Stok Masuk (Klaim)',
            'Total Stok Real Saat Ini',
            'Status Stok',
            'Terakhir Diperbarui',
        ];

        $no = 1;
        foreach ($this->items as $item) {
            $stokReal = (int)$item['total_stok_real'];
            $statusLabel = $stokReal === 0 ? 'Habis (0)' : ($stokReal <= 5 ? "Kritis ({$stokReal})" : 'Aman');

            $rows[] = [
                $no++,
                $item['kode_barang'],
                $item['nama_barang'],
                $item['satuan'],
                (int)$item['stok_opname_awal'],
                (int)$item['stok_masuk_klaim'],
                $stokReal,
                $statusLabel,
                $item['terakhir_diperbarui'] ?? '-',
            ];
        }

        // Summary Row
        $totAwal = array_sum(array_column($this->items, 'stok_opname_awal'));
        $totKlaim = array_sum(array_column($this->items, 'stok_masuk_klaim'));

        $rows[] = [
            '',
            '',
            'TOTAL KESELURUHAN',
            '',
            $totAwal,
            $totKlaim,
            $totalStokReal,
            '',
            '',
        ];

        return collect($rows);
    }

    public function registerEvents(): array
    {
        return [
            AfterSheet::class => function (AfterSheet $event) {
                $sheet = $event->sheet->getDelegate();

                // Merge Title Block
                $sheet->mergeCells('A1:I1');
                $sheet->mergeCells('A2:I2');
                $sheet->mergeCells('A3:I3');
                $sheet->mergeCells('A4:I4');

                $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('FF1E3A8A'));
                $sheet->getStyle('A2')->getFont()->setBold(true)->setSize(12)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('FF0F172A'));
                $sheet->getStyle('A3')->getFont()->setSize(9)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('FF475569'));
                $sheet->getStyle('A4')->getFont()->setItalic(true)->setSize(9)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('FFDC2626'));

                // Table Header (Row 6)
                $sheet->getStyle('A6:I6')->applyFromArray([
                    'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 10],
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '1E40AF']],
                    'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
                ]);
                $sheet->getRowDimension(6)->setRowHeight(26);

                $itemCount = count($this->items);
                $startRow = 7;
                $endRow = $startRow + $itemCount - 1;
                $totalRow = $endRow + 1;

                // Border All Cells
                $sheet->getStyle("A6:I{$totalRow}")->applyFromArray([
                    'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'CBD5E1']]],
                ]);

                // Format Per Data Row
                for ($i = 0; $i < $itemCount; $i++) {
                    $rowNum = $startRow + $i;
                    $item = $this->items[$i];
                    $stokReal = (int)$item['total_stok_real'];

                    $sheet->getStyle("A{$rowNum}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("B{$rowNum}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("C{$rowNum}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);
                    $sheet->getStyle("D{$rowNum}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("E{$rowNum}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                    $sheet->getStyle("F{$rowNum}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                    $sheet->getStyle("G{$rowNum}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                    $sheet->getStyle("H{$rowNum}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("I{$rowNum}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

                    // Highlight Kritis / Kosong (Recommendation 1: Color Warning in Excel)
                    if ($stokReal === 0) {
                        // Merah untuk stok 0
                        $sheet->getStyle("G{$rowNum}:H{$rowNum}")->applyFromArray([
                            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'FEE2E2']],
                            'font' => ['bold' => true, 'color' => ['rgb' => '991B1B']],
                        ]);
                    } elseif ($stokReal <= 5) {
                        // Kuning/Amber untuk stok kritis
                        $sheet->getStyle("G{$rowNum}:H{$rowNum}")->applyFromArray([
                            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'FEF3C7']],
                            'font' => ['bold' => true, 'color' => ['rgb' => '92400E']],
                        ]);
                    } else {
                        // Hijau untuk stok aman
                        $sheet->getStyle("G{$rowNum}:H{$rowNum}")->applyFromArray([
                            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'ECFDF5']],
                            'font' => ['bold' => true, 'color' => ['rgb' => '065F46']],
                        ]);
                    }
                }

                // Total Row
                $sheet->getStyle("A{$totalRow}:I{$totalRow}")->applyFromArray([
                    'font' => ['bold' => true, 'color' => ['rgb' => '0F172A']],
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'F1F5F9']],
                ]);
                $sheet->getStyle("C{$totalRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);
                $sheet->getStyle("E{$totalRow}:G{$totalRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
            },
        ];
    }
}
