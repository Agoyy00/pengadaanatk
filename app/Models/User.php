<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasFactory, Notifiable, HasApiTokens;

    /**
     * Kolom yang boleh di-mass assign.
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'is_ldap',
        'role_id',
        'unit',
        'unit_tahun_akademik',
    ];

    /**
     * Kolom yang disembunyikan saat serialisasi.
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Casting atribut.
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password'          => 'hashed',
            'is_ldap'           => 'boolean',
            'role_id'           => 'integer',
        ];
    }

    /**
     * Relasi ke Role.
     * Pastikan kamu punya App\Models\Role dengan kolom "name" (admin/user).
     */
    public function role()
    {
        return $this->belongsTo(Role::class);
    }

    public function isSuperAdmin(): bool
    {
        return (int) $this->role_id === 1 || strtolower($this->role?->name ?? '') === 'superadmin';
    }

    public function isAdmin(): bool
    {
        return (int) $this->role_id === 2 || strtolower($this->role?->name ?? '') === 'admin';
    }

    public function isUser(): bool
    {
        return (int) $this->role_id === 3 || strtolower($this->role?->name ?? '') === 'user';
    }

}
