<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('pengajuan_items', function (Blueprint $table) {
            if (!Schema::hasColumn('pengajuan_items', 'is_claimed')) {
                $table->boolean('is_claimed')->default(false)->after('subtotal');
            }
            if (!Schema::hasColumn('pengajuan_items', 'claimed_at')) {
                $table->timestamp('claimed_at')->nullable()->after('is_claimed');
            }
            if (!Schema::hasColumn('pengajuan_items', 'claimed_by')) {
                $table->foreignId('claimed_by')->nullable()->after('claimed_at')->constrained('users')->nullOnDelete();
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('pengajuan_items', function (Blueprint $table) {
            if (Schema::hasColumn('pengajuan_items', 'claimed_by')) {
                $table->dropForeign(['claimed_by']);
                $table->dropColumn('claimed_by');
            }
            if (Schema::hasColumn('pengajuan_items', 'claimed_at')) {
                $table->dropColumn('claimed_at');
            }
            if (Schema::hasColumn('pengajuan_items', 'is_claimed')) {
                $table->dropColumn('is_claimed');
            }
        });
    }
};
