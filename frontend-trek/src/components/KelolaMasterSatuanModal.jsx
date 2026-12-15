import React, { useState, useEffect } from "react";
import Swal from "sweetalert2";
import { FaTags, FaPlus, FaTrashAlt, FaTimes, FaSearch, FaCheck } from "react-icons/fa";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

const toTitleCase = (str) => {
  if (!str) return "";
  return String(str)
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
};

export default function KelolaMasterSatuanModal({ isOpen, onClose, onUpdate, currentSelected }) {
  const token = localStorage.getItem("token");

  const [satuans, setSatuans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [newSatuan, setNewSatuan] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (isOpen) {
      loadSatuans();
      setNewSatuan("");
      setSearch("");
    }
  }, [isOpen]);

  const loadSatuans = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/options/satuan`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setSatuans(json.data);
      }
    } catch (err) {
      console.error("Gagal memuat master satuan:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddSatuan = async (e) => {
    if (e) e.preventDefault();

    const trimmed = newSatuan.trim();
    if (!trimmed) {
      Swal.fire("Peringatan", "Nama satuan wajib diisi.", "warning");
      return;
    }

    const formatted = toTitleCase(trimmed);

    // Cek duplikasi
    const exists = satuans.some(
      (s) => toTitleCase(s.value) === formatted
    );
    if (exists) {
      Swal.fire("Info", `Satuan "${formatted}" sudah terdaftar dalam sistem.`, "info");
      return;
    }

    // Konfirmasi anti-typo
    const confirmResult = await Swal.fire({
      title: "Konfirmasi Satuan Baru",
      html: `Apakah nama satuan <strong>"${formatted}"</strong> sudah benar dan bebas typo?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Ya, Simpan Satuan",
      cancelButtonText: "Perbaiki",
      confirmButtonColor: "#2563eb",
      cancelButtonColor: "#64748b",
    });

    if (!confirmResult.isConfirmed) return;

    try {
      setSubmitting(true);
      const res = await fetch(`${API_BASE}/options/satuan`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        body: JSON.stringify({ value: formatted }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal menyimpan satuan baru.");
      }

      Swal.fire({
        icon: "success",
        title: "Satuan Berhasil Ditambahkan",
        text: `Satuan "${formatted}" telah ditambahkan dan siap digunakan.`,
        timer: 1600,
        showConfirmButton: false,
      });

      setNewSatuan("");
      await loadSatuans();
      if (onUpdate) {
        onUpdate(formatted);
      }
    } catch (err) {
      console.error("Error menambah satuan:", err);
      Swal.fire("Error", err.message || "Gagal menambahkan satuan.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSatuan = async (opt) => {
    const confirmResult = await Swal.fire({
      title: "Hapus Satuan?",
      html: `Apakah Anda yakin ingin menghapus satuan <strong>"${opt.value}"</strong> dari daftar opsi pilihan?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
    });

    if (!confirmResult.isConfirmed) return;

    try {
      const res = await fetch(`${API_BASE}/options/${opt.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal menghapus satuan.");
      }

      Swal.fire({
        icon: "success",
        title: "Satuan Dihapus",
        text: `Satuan "${opt.value}" telah dihapus.`,
        timer: 1400,
        showConfirmButton: false,
      });

      await loadSatuans();
      if (onUpdate) {
        onUpdate();
      }
    } catch (err) {
      console.error("Error menghapus satuan:", err);
      Swal.fire("Error", err.message || "Gagal menghapus satuan.", "error");
    }
  };

  if (!isOpen) return null;

  const filteredSatuans = satuans.filter((s) =>
    (s.value || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: 16,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: 20,
          width: "100%",
          maxWidth: 620,
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          display: "flex",
          flexDirection: "column",
          maxHeight: "90vh",
          overflow: "hidden",
          animation: "modalFadeIn 0.2s ease-out",
        }}
      >
        {/* Header Modal */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "linear-gradient(to right, #f8fafc, #ffffff)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "#eff6ff",
                color: "#2563eb",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 20,
              }}
            >
              <FaTags />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#0f172a" }}>
                Kelola Satuan Barang ATK
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: "#64748b", marginTop: 2 }}>
                Kelola master pilihan satuan untuk form tambah & edit barang
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              color: "#94a3b8",
              fontSize: 18,
              padding: 6,
              borderRadius: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            title="Tutup Modal"
          >
            <FaTimes />
          </button>
        </div>

        {/* Body Modal */}
        <div style={{ padding: "24px", overflowY: "auto", flex: 1 }}>
          {/* Form Tambah Satuan */}
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: 14,
              padding: "16px 18px",
              marginBottom: 20,
            }}
          >
            <label
              style={{
                display: "block",
                fontSize: 13,
                fontWeight: 700,
                color: "#334155",
                marginBottom: 8,
              }}
            >
              ➕ Tambah Satuan Ukuran Baru
            </label>
            <form
              onSubmit={handleAddSatuan}
              style={{ display: "flex", gap: 10, alignItems: "center" }}
            >
              <input
                type="text"
                placeholder="Contoh: Rim, Dus, Box, Botol, Roll, Lusin..."
                value={newSatuan}
                onChange={(e) => setNewSatuan(e.target.value)}
                style={{
                  flex: 1,
                  padding: "10px 14px",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  fontSize: 14,
                  outline: "none",
                  background: "#ffffff",
                }}
                disabled={submitting}
              />
              <button
                type="submit"
                disabled={submitting || !newSatuan.trim()}
                style={{
                  padding: "10px 18px",
                  borderRadius: 10,
                  border: "none",
                  background: submitting || !newSatuan.trim() ? "#94a3b8" : "#2563eb",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: submitting || !newSatuan.trim() ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  whiteSpace: "nowrap",
                  transition: "background 0.2s",
                }}
              >
                <FaPlus size={12} />
                {submitting ? "Menyimpan..." : "Tambah Satuan"}
              </button>
            </form>
            <div style={{ fontSize: 11, color: "#64748b", marginTop: 6 }}>
              💡 Satuan yang ditambahkan akan otomatis muncul di opsi pilihan form barang.
            </div>
          </div>

          {/* Section Daftar Satuan */}
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>
                  Daftar Satuan Terdaftar
                </span>
                <span
                  style={{
                    background: "#e0e7ff",
                    color: "#3730a3",
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 999,
                  }}
                >
                  {satuans.length} Satuan
                </span>
              </div>

              {/* Input Search */}
              <div
                style={{
                  position: "relative",
                  width: 180,
                }}
              >
                <FaSearch
                  style={{
                    position: "absolute",
                    left: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "#94a3b8",
                    fontSize: 12,
                  }}
                />
                <input
                  type="text"
                  placeholder="Cari satuan..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "6px 10px 6px 30px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    fontSize: 12,
                    boxSizing: "border-box",
                  }}
                />
              </div>
            </div>

            {loading ? (
              <div style={{ textAlign: "center", padding: "30px 0", color: "#64748b" }}>
                Memuat daftar satuan...
              </div>
            ) : filteredSatuans.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "30px 16px",
                  background: "#f8fafc",
                  borderRadius: 12,
                  border: "1px dashed #cbd5e1",
                  color: "#64748b",
                  fontSize: 13,
                }}
              >
                {search
                  ? `Tidak ada satuan yang cocok dengan kata kunci "${search}".`
                  : "Belum ada satuan yang tersimpan."}
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  maxHeight: 240,
                  overflowY: "auto",
                  padding: "4px 2px",
                }}
              >
                {filteredSatuans.map((opt) => {
                  const isCurrent =
                    currentSelected &&
                    toTitleCase(opt.value) === toTitleCase(currentSelected);

                  return (
                    <div
                      key={opt.id || opt.value}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "6px 12px",
                        borderRadius: 10,
                        background: isCurrent ? "#eff6ff" : "#f1f5f9",
                        border: isCurrent ? "1px solid #93c5fd" : "1px solid #e2e8f0",
                        fontSize: 13,
                        fontWeight: 600,
                        color: isCurrent ? "#1d4ed8" : "#334155",
                        transition: "all 0.15s",
                      }}
                    >
                      {isCurrent && <FaCheck size={11} color="#2563eb" />}
                      <span>{opt.value}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSatuan(opt)}
                        title={`Hapus satuan "${opt.value}"`}
                        style={{
                          background: "transparent",
                          border: "none",
                          padding: "2px",
                          cursor: "pointer",
                          color: "#94a3b8",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 4,
                          transition: "color 0.15s",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = "#dc2626")}
                        onMouseLeave={(e) => (e.currentTarget.style.color = "#94a3b8")}
                      >
                        <FaTimes size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Modal */}
        <div
          style={{
            padding: "16px 24px",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "flex-end",
            background: "#f8fafc",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "10px 20px",
              borderRadius: 10,
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#334155",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
