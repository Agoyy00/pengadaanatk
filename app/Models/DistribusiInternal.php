<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DistribusiInternal extends Model
{
    use HasFactory;

    protected $table = 'distribusi_internals';

    protected $fillable = [
        'user_id',
        'unit',
        'barang_id',
        'nama_pengambil',
        'status_pengambil',
        'jumlah',
        'keperluan',
        'tanggal',
    ];

    protected $casts = [
        'tanggal' => 'datetime',
        'jumlah'  => 'integer',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function barang(): BelongsTo
    {
        return $this->belongsTo(Barang::class);
    }
}
