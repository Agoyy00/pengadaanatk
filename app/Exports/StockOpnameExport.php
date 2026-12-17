<?php

namespace App\Exports;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Maatwebsite\Excel\Concerns\FromCollection;
use Maatwebsite\Excel\Concerns\WithColumnWidths;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithStrictNullComparison;
use Maatwebsite\Excel\Concerns\WithTitle;
use Maatwebsite\Excel\Events\AfterSheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;

class StockOpnameExport implements WithMultipleSheets
{
    protected Collection $records;
    protected string $filterSummary;
    protected string $timestampStr;

    public function __construct(Collection $records, string $filterSummary = 'Semua Unit | Semua Status | Semua Periode')
    {
        $this->records = $records;
        $this->filterSummary = $filterSummary;
        $this->timestampStr = Carbon::now('Asia/Jakarta')->translatedFormat('d F Y, H:i') . ' WIB';
    }

    public function sheets(): array
    {
        if ($this->records->isEmpty()) {
            return [
                new StockOpnameUnitSheet(
                    '',
                    'Laporan Stock Opname',
                    collect(),
                    $this->filterSummary,
                    $this->timestampStr
                ),
            ];
        }

        $grouped = $this->records
            ->groupBy(fn ($so) => $so->unit ?: ($so->user?->unit ?: 'Unit Lainnya'))
            ->sortKeys();

        $sheets = [];
        $usedTitles = [];

        foreach ($grouped as $unitName => $unitRecords) {
            $sheetTitle = $this->generateUniqueSheetTitle((string) $unitName, $usedTitles);
            $usedTitles[] = $sheetTitle;

            $sheets[] = new StockOpnameUnitSheet(
                (string) $unitName,
                $sheetTitle,
                $unitRecords,
                $this->filterSummary,
                $this->timestampStr
            );
        }

        return $sheets;
    }

    /**
     * Pastikan nama sheet valid untuk Excel (maks 31 karakter, tanpa karakter terlarang \ / ? * : [ ], dan unik).
     */
    protected function generateUniqueSheetTitle(string $rawTitle, array $existingTitles): string
    {
        $clean = preg_replace('/[\\\\\/\?\*\:\[\]]/', ' ', $rawTitle);
        $clean = trim(preg_replace('/\s+/', ' ', $clean));
        if ($clean === '') {
            $clean = 'Unit';
        }

        $base = mb_substr($clean, 0, 31);
        $title = $base;
        $counter = 1;

        while (in_array(mb_strtolower($title), array_map('mb_strtolower', $existingTitles), true)) {
            $suffix = " ({$counter})";
            $maxBaseLen = 31 - mb_strlen($suffix);
            $title = mb_substr($clean, 0, max(1, $maxBaseLen)) . $suffix;
            $counter++;
        }

        return $title;
    }
}

class StockOpnameUnitSheet implements FromCollection, WithHeadings, WithTitle, WithColumnWidths, WithEvents, WithStrictNullComparison
{
    protected string $unitName;
    protected string $sheetTitle;
    protected Collection $records;
    protected string $filterSummary;
    protected string $timestampStr;

    public function __construct(
        string $unitName,
        string $sheetTitle,
        Collection $records,
        string $filterSummary,
        string $timestampStr
    ) {
        $this->unitName = $unitName;
        $this->sheetTitle = $sheetTitle;
        $this->records = $records;
        $this->filterSummary = $filterSummary;
        $this->timestampStr = $timestampStr;
    }

    public function title(): string
    {
        return $this->sheetTitle;
    }

    protected function formatStatusLabel(?string $status): string
    {
        return match (strtolower((string) $status)) {
            'pending'  => 'Pending',
            'verified' => 'Diverifikasi Admin',
            'approved' => 'Disetujui Superadmin',
            'rejected' => 'Ditolak',
            default    => ucfirst((string) ($status ?: 'Pending')),
        };
    }

    public function collection(): Collection
    {
        return $this->records->values()->map(function ($so) {
            $jumlahBarang = (int) ($so->stok_fisik ?? 0);
            $hasVerifikasi = $so->hasil_verifikasi !== null;
            $hasilVerifikasi = $hasVerifikasi ? (int) $so->hasil_verifikasi : '-';
            $selisih = $hasVerifikasi ? abs($jumlahBarang - (int) $so->hasil_verifikasi) : '-';

            $unitName = $so->unit ?: ($so->user?->unit ?: 'Unit Lainnya');
            $tanggal = $so->created_at
                ? Carbon::parse($so->created_at)->timezone('Asia/Jakarta')->format('d/m/Y H:i')
                : '-';

            return [
                'tanggal_opname'   => $tanggal,
                'nama_unit'        => $unitName,
                'pemohon'          => $so->user?->name ?? '-',
                'kode_barang'      => $so->barang?->kode ?? '-',
                'nama_barang'      => $so->barang?->nama ?? 'Barang Terhapus',
                'satuan'           => $so->satuan ?: ($so->barang?->satuan ?: '-'),
                'jumlah_barang'    => $jumlahBarang,
                'hasil_verifikasi' => $hasilVerifikasi,
                'selisih'          => $selisih,
                'status_akhir'     => $this->formatStatusLabel($so->status),
            ];
        });
    }

    public function headings(): array
    {
        $title = $this->unitName !== ''
            ? 'LAPORAN HASIL STOCK OPNAME - ' . mb_strtoupper($this->unitName)
            : 'LAPORAN HASIL STOCK OPNAME BARANG ATK - UNIVERSITAS YARSI';

        return [
            [$title, '', '', '', '', '', '', '', '', ''],
            ['Filter: ' . $this->filterSummary . ' | Dicetak: ' . $this->timestampStr, '', '', '', '', '', '', '', '', ''],
            [
                'Tanggal Opname',
                'Nama Unit',
                'Pemohon',
                'Kode Barang',
                'Nama Barang',
                'Satuan',
                'Jumlah Barang',
                'Hasil Verifikasi',
                'Selisih',
                'Status Akhir',
            ],
        ];
    }

    public function columnWidths(): array
    {
        return [
            'A' => 18,
            'B' => 28,
            'C' => 22,
            'D' => 14,
            'E' => 38,
            'F' => 12,
            'G' => 16,
            'H' => 20,
            'I' => 12,
            'J' => 22,
        ];
    }

    public function registerEvents(): array
    {
        return [
            AfterSheet::class => function (AfterSheet $event) {
                $sheet = $event->sheet->getDelegate();
                $dataCount = $this->records->count();
                $headerRow = 3;
                $firstDataRow = 4;
                $lastRow = max($headerRow, $firstDataRow + $dataCount - 1);

                $sheet->mergeCells('A1:J1');
                $sheet->mergeCells('A2:J2');
                $sheet->getRowDimension(1)->setRowHeight(26);
                $sheet->getRowDimension(2)->setRowHeight(20);
                $sheet->getRowDimension($headerRow)->setRowHeight(28);

                $sheet->getStyle('A1')->applyFromArray([
                    'font' => ['bold' => true, 'size' => 13, 'color' => ['rgb' => '005826']],
                    'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
                ]);
                $sheet->getStyle('A2')->applyFromArray([
                    'font' => ['italic' => true, 'size' => 10, 'color' => ['rgb' => '475569']],
                    'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
                ]);

                $sheet->getStyle("A{$headerRow}:J{$headerRow}")->applyFromArray([
                    'font' => ['bold' => true, 'size' => 10.5, 'color' => ['rgb' => 'FFFFFF']],
                    'fill' => [
                        'fillType' => Fill::FILL_SOLID,
                        'startColor' => ['rgb' => '005826'],
                    ],
                    'alignment' => [
                        'horizontal' => Alignment::HORIZONTAL_CENTER,
                        'vertical' => Alignment::VERTICAL_CENTER,
                        'wrapText' => true,
                    ],
                ]);

                if ($dataCount > 0) {
                    $sheet->getStyle("A{$headerRow}:J{$lastRow}")
                        ->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN)
                        ->getColor()->setRGB('CBD5E1');

                    $sheet->getStyle("A{$firstDataRow}:A{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("D{$firstDataRow}:D{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("F{$firstDataRow}:F{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("G{$firstDataRow}:I{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                    $sheet->getStyle("G{$firstDataRow}:I{$lastRow}")->getNumberFormat()->setFormatCode('#,##0');
                    $sheet->getStyle("J{$firstDataRow}:J{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

                    for ($row = $firstDataRow; $row <= $lastRow; $row++) {
                        if ($row % 2 === 1) {
                            $sheet->getStyle("A{$row}:J{$row}")->getFill()
                                ->setFillType(Fill::FILL_SOLID)
                                ->getStartColor()->setRGB('F8FAFC');
                        }
                    }
                }
            },
        ];
    }
}
