import React, { useState, useEffect, useMemo, useRef } from "react";
import Swal from "sweetalert2";
import {
  FaBoxes,
  FaUser,
  FaUserTie,
  FaTimes
} from "react-icons/fa";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

// NumericInput component that allows empty values during typing
const NumericInput = ({ value, onChange, placeholder = "", disabled = false, className = "", readOnly = false, min, max }) => {
  const [display, setDisplay] = useState(() => {
    const v = value ?? 0;
    return v === 0 ? "" : String(v);
  });
  const justBlurred = useRef(false);

  useEffect(() => {
    if (justBlurred.current) {
      justBlurred.current = false;
      return;
    }
    const v = value ?? 0;
    setDisplay(v === 0 ? "" : String(v));
  }, [value]);

  const handleChange = (e) => {
    const raw = e.target.value;
    const cleaned = raw.replace(/[^0-9]/g, "");
    const num = cleaned === "" ? 0 : parseInt(cleaned, 10) || 0;
    if (max !== undefined && num > max) {
      setDisplay(String(max));
      onChange(max);
      return;
    }
    if (min !== undefined && num < min && cleaned !== "") {
      setDisplay(String(min));
      onChange(min);
      return;
    }
    setDisplay(cleaned);
    onChange(num);
  };

  const handleBlur = () => {
    if (display === "") {
      justBlurred.current = true;
      setDisplay("");
      onChange(0);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      className={className}
      value={display}
      onChange={handleChange}
      onBlur={handleBlur}
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readOnly}
      style={{
        width: "100px",
        textAlign: "center",
        padding: "10px",
        borderRadius: 10,
        border: "1.5px solid #cbd5e1",
        fontSize: 16,
        fontWeight: 700,
        boxSizing: "border-box",
      }}
    />
  );
};

export default function FormDistribusiInternalModal({ isOpen, onClose, onSuccess }) {
  const token = localStorage.getItem("token");

  const [activeTab, setActiveTab] = useState("form"); // "form" | "history"

  // Form states
  const [namaPengambil, setNamaPengambil] = useState("");
  const [statusPengambil, setStatusPengambil] = useState("Staff");
  const [selectedBarangId, setSelectedBarangId] = useState("");
  const [jumlah, setJumlah] = useState(1);
  const [keperluan, setKeperluan] = useState("");

  // Validation state
  const [formErrors, setFormErrors] = useState({});

  // Search & Items state
  const [availableItems, setAvailableItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [barangSearch, setBarangSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // History state
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Validate form
  const validateForm = () => {
    const errors = {};
    if (!namaPengambil.trim()) {
      errors.namaPengambil = "Nama pengambil wajib diisi.";
    }
    if (!selectedBarangId) {
      errors.selectedBarangId = "Silakan pilih item/barang yang akan diambil.";
    }
    const numJumlah = parseInt(jumlah, 10);
    if (isNaN(numJumlah) || numJumlah <= 0) {
      errors.jumlah = "Jumlah barang harus lebih dari 0.";
    } else if (selectedItem && numJumlah > selectedItem.sisa_stok) {
      errors.jumlah = `Jumlah melebihi sisa stok (${selectedItem.sisa_stok} ${selectedItem.satuan}).`;
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

// Check if form is valid
  const isFormValid = () => {
    if (!namaPengambil.trim()) return false;
    if (!selectedBarangId) return false;
    const numJumlah = parseInt(jumlah, 10);
    if (isNaN(numJumlah) || numJumlah <= 0) return false;
    if (selectedItem && numJumlah > selectedItem.sisa_stok) return false;
    return true;
  };

  // Load available items strictly owned by user
  const loadAvailableItems = async () => {
    setLoadingItems(true);
    try {
      const res = await fetch(`${API_BASE}/distribusi-internal/available-items`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.items)) {
        setAvailableItems(json.items);
        if (json.items.length > 0 && !selectedBarangId) {
          setSelectedBarangId(json.items[0].barang_id);
        }
      }
    } catch (err) {
      console.error("Gagal memuat barang user:", err);
    } finally {
      setLoadingItems(false);
    }
  };

  // Load history of internal distribution
  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch(`${API_BASE}/distribusi-internal`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setHistoryList(json.data);
      }
    } catch (err) {
      console.error("Gagal memuat riwayat distribusi:", err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadAvailableItems();
      if (activeTab === "history") {
        loadHistory();
      }
    }
  }, [isOpen, activeTab]);

  // Selected Item details
  const selectedItem = useMemo(() => {
    return availableItems.find((i) => String(i.barang_id) === String(selectedBarangId));
  }, [availableItems, selectedBarangId]);

  // Filtered Items for dropdown / search
  const filteredItems = useMemo(() => {
    if (!barangSearch.trim()) return availableItems;
    const q = barangSearch.toLowerCase();
    return availableItems.filter(
      (i) =>
        i.nama.toLowerCase().includes(q) ||
        (i.kode && i.kode.toLowerCase().includes(q))
    );
  }, [availableItems, barangSearch]);

  // Form tab content (computed to avoid nested ternary parsing issues)
  const formTabContent = loadingItems
    ? (
        <div style={{ textAlign: "center", padding: "40px 0", color: "#64748b" }}>
          <div className="ldap-spinner" style={{ margin: "0 auto 12px auto" }} />
          <span>Memeriksa daftar stok opname Anda...</span>
        </div>
      )
    : availableItems.length === 0
    ? (
        <div
          style={{
            textAlign: "center",
            padding: "30px 20px",
            background: "#fef2f2",
            borderRadius: 12,
            border: "1px solid #fecaca",
          }}
        >
          <div style={{ fontSize: 36, marginBottom: 10 }}>⚠️</div>
          <h4 style={{ margin: "0 0 6px 0", color: "#991b1b", fontSize: 16 }}>
            Belum Ada Stok Barang yang Tersedia
          </h4>
          <p style={{ margin: "0", fontSize: 13, color: "#7f1d1d", lineHeight: 1.5 }}>
            Anda belum memiliki barang di dalam Stok Opname Anda. Form ini hanya menampilkan barang-barang yang dimiliki/diajukan oleh user unit Anda.
          </p>
        </div>
      )
    : (
      <form id="distribusi-internal-form" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* 1. Nama Pengambil */}
        <div>
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#1e293b", marginBottom: 6 }}>
            Nama Pengambil <span style={{ color: "#dc2626" }}>*</span>
          </label>
          <div style={{ position: "relative" }}>
            <input
              type="text"
              className="input-pro"
              placeholder="Contoh: Dr. Budi Santoso atau Siti Aminah"
              value={namaPengambil}
              onChange={(e) => {
                setNamaPengambil(e.target.value);
                setFormErrors((prev) => ({ ...prev, namaPengambil: undefined }));
              }}
              required
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 10,
                border: formErrors.namaPengambil ? "1.5px solid #ef4444" : "1.5px solid #cbd5e1",
                fontSize: 14,
                boxSizing: "border-box",
              }}
            />
            {formErrors.namaPengambil && (
              <div style={{ fontSize: 12, color: "#ef4444", marginTop: 4 }}>{formErrors.namaPengambil}</div>
            )}
          </div>
        </div>

        {/* 2. Status Pengambil */}
        <div>
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#1e293b", marginBottom: 6 }}>
            Status Pengambil <span style={{ color: "#dc2626" }}>*</span>
          </label>
          <div style={{ display: "flex", gap: 12 }}>
            <label
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 16px",
                borderRadius: 10,
                border: statusPengambil === "Staff" ? "2px solid #005826" : "1.5px solid #e2e8f0",
                background: statusPengambil === "Staff" ? "#f0fdf4" : "#ffffff",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              <input
                type="radio"
                name="statusPengambil"
                value="Staff"
                checked={statusPengambil === "Staff"}
                onChange={() => setStatusPengambil("Staff")}
                style={{ accentColor: "#005826" }}
              />
              <FaUser style={{ color: statusPengambil === "Staff" ? "#005826" : "#64748b" }} />
              <span style={{ fontWeight: 600, fontSize: 13.5, color: "#0f172a" }}>Staff</span>
            </label>
            <label
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 16px",
                borderRadius: 10,
                border: statusPengambil === "Dosen" ? "2px solid #005826" : "1.5px solid #e2e8f0",
                background: statusPengambil === "Dosen" ? "#f0fdf4" : "#ffffff",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              <input
                type="radio"
                name="statusPengambil"
                value="Dosen"
                checked={statusPengambil === "Dosen"}
                onChange={() => setStatusPengambil("Dosen")}
                style={{ accentColor: "#005826" }}
              />
              <FaUserTie style={{ color: statusPengambil === "Dosen" ? "#005826" : "#64748b" }} />
              <span style={{ fontWeight: 600, fontSize: 13.5, color: "#0f172a" }}>Dosen</span>
            </label>
          </div>
        </div>

        {/* 3. Item / Barang (Filtered to user's stock only!) */}
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <label style={{ fontSize: 13, fontWeight: 700, color: "#1e293b" }}>
              Item / Barang ATK <span style={{ color: "#dc2626" }}>*</span>
            </label>
            <span style={{ fontSize: 11.5, color: "#005826", fontWeight: 600, background: "#f0fdf4", padding: "2px 8px", borderRadius: 10 }}>
              ✓ Terfilter: Khusus Barang Milik User ({availableItems.length})
            </span>
          </div>

          <select
            className="select-input"
            value={selectedBarangId}
            onChange={(e) => {
              setSelectedBarangId(e.target.value);
              setJumlah(1);
              setFormErrors((prev) => ({ ...prev, selectedBarangId: undefined }));
            }}
            style={{
              width: "100%",
              padding: "10px 14px",
              borderRadius: 10,
              border: formErrors.selectedBarangId ? "1.5px solid #ef4444" : "1.5px solid #cbd5e1",
              fontSize: 13.5,
              boxSizing: "border-box",
              background: "#ffffff",
            }}
          >
            {filteredItems.map((item) => (
              <option key={item.barang_id} value={item.barang_id}>
                {item.nama} {item.kode ? `(${item.kode})` : ""} — Sisa Stok: {item.sisa_stok} {item.satuan}
              </option>
            ))}
          </select>
          {formErrors.selectedBarangId && (
            <div style={{ fontSize: 12, color: "#ef4444", marginTop: 4 }}>{formErrors.selectedBarangId}</div>
          )}
        </div>

        {/* Item Details (show when item selected) */}
        {selectedItem && (
          <div
            style={{
              marginTop: 12,
              padding: "14px 16px",
              background: "#f8fafc",
              borderRadius: 10,
              border: "1px solid #e2e8f0",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <div>
                <div style={{ fontSize: 12, color: "#64748b" }}>Sisa Stok Saat Ini:</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: selectedItem.sisa_stok > 0 ? "#15803d" : "#dc2626" }}>
                  {selectedItem.sisa_stok} {selectedItem.satuan}
                </div>
              </div>

              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 12, color: "#64748b" }}>Estimasi Setelah Diambil:</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: (selectedItem.sisa_stok - jumlah) >= 0 ? "#0284c7" : "#dc2626" }}>
                  {Math.max(0, selectedItem.sisa_stok - jumlah)} {selectedItem.satuan}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4. Jumlah Pengambilan */}
        <div>
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#1e293b", marginBottom: 6 }}>
            Jumlah Barang Diambil <span style={{ color: "#dc2626" }}>*</span>
          </label>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <NumericInput
              value={jumlah}
              onChange={(val) => {
                setJumlah(val);
                setFormErrors((prev) => ({ ...prev, jumlah: undefined }));
              }}
              placeholder="1"
              min={1}
              max={selectedItem?.sisa_stok || 9999}
            />
            <span style={{ fontSize: 13.5, color: "#64748b", fontWeight: 600 }}>
              {selectedItem?.satuan || "Unit"}
            </span>
          </div>
          {formErrors.jumlah && (
            <div style={{ fontSize: 12, color: "#ef4444", marginTop: 4 }}>{formErrors.jumlah}</div>
          )}
        </div>

        {/* 5. Keperluan / Keterangan (Optional) */}
        <div>
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#1e293b", marginBottom: 6 }}>
            Keperluan / Keterangan <span style={{ color: "#94a3b8", fontWeight: 400 }}>(Opsional)</span>
          </label>
          <textarea
            rows="2"
            placeholder="Contoh: Keperluan perkuliahan Semester Genap, Ujian Praktikum, atau Administrasi Fakultas"
            value={keperluan}
            onChange={(e) => setKeperluan(e.target.value)}
            style={{
              width: "100%",
              padding: "10px 14px",
              borderRadius: 10,
              border: "1.5px solid #cbd5e1",
              fontSize: 13.5,
              boxSizing: "border-box",
              resize: "vertical",
            }}
          />
        </div>
      </form>
    );

  // Form Submit
  async function handleSubmit(e) {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    const numJumlah = parseInt(jumlah, 10);

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/distribusi-internal`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          nama_pengambil: namaPengambil.trim(),
          status: statusPengambil,
          barang_id: selectedBarangId,
          jumlah: numJumlah,
          keperluan: keperluan.trim() || null,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal mencatat pengambilan barang.");
      }

      Swal.fire({
        icon: "success",
        title: "Pengambilan Berhasil Dicatat!",
        html: `
          <div style="font-size: 13.5px; color: #334155; line-height: 1.6;">
            <p>Barang <strong>${selectedItem?.nama || "ATK"}</strong> sebanyak <strong>${numJumlah} ${selectedItem?.satuan || "Unit"}</strong> telah diserahkan kepada <strong>${namaPengambil}</strong> (${statusPengambil}).</p>
            <div style="margin-top: 10px; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 10px 14px; border-radius: 8px; color: #166534; font-weight: 700;">
              Sisa Stok Opname saat ini: ${json.sisa_stok} ${selectedItem?.satuan || "Unit"}
            </div>
          </div>
        `,
        timer: 3000,
        showConfirmButton: true,
        confirmButtonColor: "#005826",
      });

      // Reset Form
      setNamaPengambil("");
      setJumlah(1);
      setKeperluan("");
      setFormErrors({});

      // Refresh items and parent
      await loadAvailableItems();
      if (onSuccess) onSuccess();
    } catch (err) {
      console.error("Gagal submit distribusi:", err);
      Swal.fire("Error", err.message || "Terjadi kesalahan saat memproses data.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "18px",
          width: "100%",
          maxWidth: "640px",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          overflow: "hidden",
          animation: "fadeIn 0.2s ease-out",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div
          style={{
            padding: "20px 24px",
            background: "linear-gradient(135deg, #005826 0%, #15803d 100%)",
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  background: "rgba(255,255,255,0.2)",
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 16,
                }}
              >
                <FaBoxes />
              </div>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
                Form Pengambilan Barang
              </h3>
            </div>
            <p style={{ margin: "4px 0 0 44px", fontSize: "12.5px", color: "rgba(255,255,255,0.85)" }}>
              Distribusi Internal: Catat pengeluaran stok ATK untuk Dosen & Staff
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: "#fee2e2",
              border: "none",
              borderRadius: "50%",
              width: 32,
              height: 32,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#dc2626",
              cursor: "pointer",
              fontSize: 14,
              fontWeight: "bold",
              transition: "all 0.15s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "#ef4444";
              e.currentTarget.style.color = "#ffffff";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "#fee2e2";
              e.currentTarget.style.color = "#dc2626";
            }}
          >
            <FaTimes />
          </button>
        </div>

        {/* TABS */}
        <div
          style={{
            display: "flex",
            borderBottom: "1px solid #e2e8f0",
            background: "#f8fafc",
            padding: "0 24px",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("form")}
            style={{
              padding: "12px 18px",
              border: "none",
              borderBottom: activeTab === "form" ? "3px solid #005826" : "3px solid transparent",
              background: "transparent",
              color: activeTab === "form" ? "#005826" : "#64748b",
              fontWeight: activeTab === "form" ? 700 : 500,
              fontSize: "13.5px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            Form Pengambilan
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("history");
              loadHistory();
            }}
            style={{
              padding: "12px 18px",
              border: "none",
              borderBottom: activeTab === "history" ? "3px solid #005826" : "3px solid transparent",
              background: "transparent",
              color: activeTab === "history" ? "#005826" : "#64748b",
              fontWeight: activeTab === "history" ? 700 : 500,
              fontSize: "13.5px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            Riwayat Pengambilan Internal
          </button>
        </div>

        {/* BODY */}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
          <div style={{ padding: "22px 24px", overflowY: "auto", flex: 1, minHeight: 0 }}>
            {activeTab === "form" ? formTabContent : (
            /* ================= TAB 2: RIWAYAT PENGAMBILAN INTERNAL ================= */
            <div>
              {loadingHistory ? (
                <div style={{ textAlign: "center", padding: "40px 0", color: "#64748b" }}>
                  <div className="ldap-spinner" style={{ margin: "0 auto 12px auto" }} />
                  <span>Memuat riwayat transaksi internal...</span>
                </div>
              ) : historyList.length === 0 ? (
                <div style={{ textAlign: "center", padding: "40px 0", color: "#94a3b8" }}>
                  <div style={{ fontSize: 32, marginBottom: 8 }}>📝</div>
                  Belum ada catatan pengambilan barang internal.
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#64748b" }}>
                        <th style={{ padding: "8px 12px", textAlign: "left" }}>Tanggal</th>
                        <th style={{ padding: "8px 12px", textAlign: "left" }}>Pengambil</th>
                        <th style={{ padding: "8px 12px", textAlign: "left" }}>Barang</th>
                        <th style={{ padding: "8px 12px", textAlign: "center" }}>Jumlah</th>
                        <th style={{ padding: "8px 12px", textAlign: "left" }}>Keperluan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyList.map((h) => (
                        <tr key={h.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "10px 12px", color: "#64748b", whiteSpace: "nowrap" }}>
                            {h.tanggal ? new Date(h.tanggal).toLocaleDateString("id-ID") : "-"}
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            <div style={{ fontWeight: 700, color: "#1e293b" }}>{h.nama_pengambil}</div>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "2px 8px",
                                borderRadius: 10,
                                background: h.status_pengambil === "Dosen" ? "#eff6ff" : "#f1f5f9",
                                color: h.status_pengambil === "Dosen" ? "#1d4ed8" : "#475569",
                              }}
                            >
                              {h.status_pengambil}
                            </span>
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            <div style={{ fontWeight: 600, color: "#0f172a" }}>
                              {h.barang?.nama || "Barang"}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#94a3b8" }}>{h.barang?.kode}</div>
                          </td>
                          <td style={{ padding: "10px 12px", textAlign: "center", fontWeight: 800, color: "#dc2626" }}>
                            -{h.jumlah} {h.barang?.satuan || "Unit"}
                          </td>
                          <td style={{ padding: "10px 12px", color: "#64748b" }}>
                            {h.keperluan || "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            )}
        </div>

        {/* STICKY FOOTER - Only show for form tab */}
        {activeTab === "form" && availableItems.length > 0 && !loadingItems && (
          <div
            style={{
              padding: "16px 24px",
              borderTop: "1px solid #e2e8f0",
              background: "#ffffff",
              display: "flex",
              justifyContent: "flex-end",
              gap: 10,
              position: "sticky",
              bottom: 0,
              zIndex: 10,
              boxShadow: "0 -4px 10px rgba(0,0,0,0.05)",
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "10px 18px",
                borderRadius: 10,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                color: "#475569",
                fontWeight: 600,
                fontSize: 13.5,
                cursor: "pointer",
              }}
            >
              Batal
            </button>

            <button
              type="submit"
              form="distribusi-internal-form"
              disabled={submitting || !isFormValid()}
              style={{
                padding: "10px 22px",
                borderRadius: 10,
                border: "none",
                background: submitting || !isFormValid()
                  ? "#94a3b8"
                  : "linear-gradient(135deg, #005826, #16a34a)",
                color: "#ffffff",
                fontWeight: 700,
                fontSize: 13.5,
                cursor: submitting || !isFormValid() ? "not-allowed" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                boxShadow: "0 2px 8px rgba(0,88,38,0.25)",
              }}
            >
              {submitting ? (
                "Menyimpan..."
              ) : (
                "Simpan & Kurangi Stok"
              )}
            </button>
          </div>
        )}
      </div>
    </div>
    </div>
  );
}