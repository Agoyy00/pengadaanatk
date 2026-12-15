import React, { useEffect, useState, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import Swal from "sweetalert2";
import "../../css/Pengajuan.css";
import "../../css/Riwayat.css";
import "../../css/layout.css";
import "../../css/tabel.css";
import RoleSwitcher from "../../components/RoleSwitcher";
import SidebarLogo from "../../components/SidebarLogo";
import DesktopSidebarToggle from "../../components/DesktopSidebarToggle";
import useSupportUnread from "../../hooks/useSupportUnread";
import api from "../../api";
import {
  FaBoxes,
  FaFilePdf,
  FaSearch,
  FaBuilding,
  FaCheckCircle,
  FaInfoCircle,
  FaSyncAlt,
  FaHistory,
  FaTimes,
  FaLayerGroup,
  FaTag
} from "react-icons/fa";

export default function DataAtkUser() {
  const navigate = useNavigate();
  const location = useLocation();

  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;
  const normalizeRole = (r) => String(r || "").toLowerCase().replace(/[\s_]+/g, "");
  const activeRole = normalizeRole(currentUser?.role);
  const { supportUnreadCount } = useSupportUnread(activeRole);

  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [kategoriFilter, setKategoriFilter] = useState("all");
  const [summary, setSummary] = useState({
    total_items: 0,
    total_stok_klaim: 0,
    user_unit: currentUser?.unit || "-",
  });
  const [availableCategories, setAvailableCategories] = useState([]);
  const [selectedDetailItem, setSelectedDetailItem] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const sidebarMenus = useMemo(() => {
    return [
      { label: "Dashboard", to: "/dashboard-user" },
      { label: "Pengumuman", to: "/pengumuman-user" },
      { label: "Stock Opname Barang", to: "/stock-opname" },
      { label: "Buat Pengajuan Baru", to: "/pengajuan" },
      { label: "Riwayat Pengajuan", to: "/riwayat" },
      { label: "Data ATK", to: "/data-atk", active: true },
      { label: "Template Dokumen", to: "/template-dokumen" },
      { label: "Support", to: "/support" },
    ];
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (kategoriFilter !== "all") params.kategori = kategoriFilter;

      const res = await api.get("/data-atk", { params });
      if (res.data?.success) {
        setData(res.data.data || []);
        setSummary({
          total_items: res.data.total_items ?? 0,
          total_stok_klaim: res.data.total_stok_klaim ?? 0,
          user_unit: res.data.user_unit || currentUser?.unit || "-",
        });
        if (Array.isArray(res.data.available_categories)) {
          setAvailableCategories(res.data.available_categories);
        }
      }
    } catch (err) {
      console.error("Gagal memuat Data ATK:", err);
      Swal.fire({
        icon: "error",
        title: "Gagal Memuat Data",
        text: err.response?.data?.message || "Terjadi kesalahan saat memuat inventaris Data ATK.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [kategoriFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchData();
  };

  const handleDownloadPdf = async () => {
    try {
      setDownloadingPdf(true);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (kategoriFilter !== "all") params.kategori = kategoriFilter;

      const res = await api.get("/data-atk/pdf", {
        params,
        responseType: "blob",
      });

      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const unitSlug = (summary.user_unit || "Unit").replace(/[^a-zA-Z0-9]/g, "_");
      link.download = `Laporan_Data_ATK_${unitSlug}_${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      Swal.fire({
        icon: "success",
        title: "PDF Berhasil Diunduh",
        text: "Laporan inventaris Data ATK resmi telah tersimpan.",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error("Gagal download PDF:", err);
      Swal.fire("Error", "Gagal mengunduh dokumen PDF. Silakan coba lagi.", "error");
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="layout">
      <DesktopSidebarToggle isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />
      {isSidebarOpen && (
        <div
          className="sidebar-overlay open"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside className={`sidebar ${isSidebarOpen ? "open" : ""}`}>
        <SidebarLogo onClose={() => setIsSidebarOpen(false)} />

        <nav className="sidebar-menu">
          {sidebarMenus.map((m) => {
            const isActive = location.pathname === m.to;
            const isSupport = m.label === "Support";
            return (
              <div
                key={m.label}
                className={`menu-item ${isActive ? "active" : ""}`}
                style={{ cursor: isActive ? "default" : "pointer" }}
                onClick={() => {
                  if (window.innerWidth <= 1024) setIsSidebarOpen(false);
                  if (!isActive) navigate(m.to);
                }}
              >
                <span>{m.label}</span>
                {isSupport && supportUnreadCount > 0 && (
                  <span className="support-badge">{supportUnreadCount}</span>
                )}
              </div>
            );
          })}
        </nav>

        <Link to="/" className="logout">
          Log Out
        </Link>
      </aside>

      {/* MAIN CONTAINER */}
      <main className={`main ${!isSidebarOpen ? "expanded" : ""}`}>
        {/* TOPBAR */}
        <header className={`topbar ${!isSidebarOpen ? "expanded" : ""}`}>
          <div className="topbar-left-wrapper">
            <button
              className={`hamburger-menu ${isSidebarOpen ? "open" : ""}`}
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              aria-label="Toggle Sidebar"
            >
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
            </button>
            <div>
              <div className="topbar-title">Data ATK Unit</div>
              <div className="topbar-sub">
                Inventaris resmi barang hasil klaim pengadaan &bull; {summary.user_unit}
              </div>
            </div>
          </div>
          <div className="topbar-right" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img src="/LogoYarsiFull.jpeg" alt="Logo Universitas YARSI" className="topbar-logo-full" />
            <span>Role: </span>
            <RoleSwitcher />
          </div>
        </header>

        {/* CONTENT */}
        <section className="main-content" style={{ padding: "24px" }}>
          {/* STAT CARDS */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "16px",
              marginBottom: "24px",
            }}
          >
            <div
              style={{
                background: "linear-gradient(135deg, #ffffff 0%, #f0fdf4 100%)",
                borderRadius: "12px",
                padding: "20px",
                border: "1px solid #bbf7d0",
                boxShadow: "0 2px 4px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: "16px",
              }}
            >
              <div
                style={{
                  width: "50px",
                  height: "50px",
                  borderRadius: "10px",
                  backgroundColor: "#005826",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "22px",
                }}
              >
                <FaBoxes />
              </div>
              <div>
                <div style={{ fontSize: "13px", color: "#64748b", fontWeight: 600 }}>Total Jenis Barang</div>
                <div style={{ fontSize: "24px", fontWeight: 800, color: "#0f172a" }}>
                  {loading ? "..." : summary.total_items} <span style={{ fontSize: "13px", fontWeight: 500, color: "#64748b" }}>Item</span>
                </div>
              </div>
            </div>

            <div
              style={{
                background: "linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)",
                borderRadius: "12px",
                padding: "20px",
                border: "1px solid #bfdbfe",
                boxShadow: "0 2px 4px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: "16px",
              }}
            >
              <div
                style={{
                  width: "50px",
                  height: "50px",
                  borderRadius: "10px",
                  backgroundColor: "#2563eb",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "22px",
                }}
              >
                <FaCheckCircle />
              </div>
              <div>
                <div style={{ fontSize: "13px", color: "#64748b", fontWeight: 600 }}>Total Stok Fisik (Klaim)</div>
                <div style={{ fontSize: "24px", fontWeight: 800, color: "#0f172a" }}>
                  {loading ? "..." : summary.total_stok_klaim} <span style={{ fontSize: "13px", fontWeight: 500, color: "#64748b" }}>Kuantitas</span>
                </div>
              </div>
            </div>

            <div
              style={{
                background: "linear-gradient(135deg, #ffffff 0%, #fdf4ff 100%)",
                borderRadius: "12px",
                padding: "20px",
                border: "1px solid #f5d0fe",
                boxShadow: "0 2px 4px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: "16px",
              }}
            >
              <div
                style={{
                  width: "50px",
                  height: "50px",
                  borderRadius: "10px",
                  backgroundColor: "#9333ea",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "22px",
                }}
              >
                <FaBuilding />
              </div>
              <div>
                <div style={{ fontSize: "13px", color: "#64748b", fontWeight: 600 }}>Unit / Bagian</div>
                <div style={{ fontSize: "18px", fontWeight: 800, color: "#0f172a", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", maxWidth: "200px" }}>
                  {summary.user_unit}
                </div>
              </div>
            </div>
          </div>

          {/* TABLE CONTAINER CARD */}
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05)",
              padding: "24px",
            }}
          >
            {/* TOOLBAR */}
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "16px",
                marginBottom: "20px",
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#0f172a" }}>
                  Daftar Barang ATK Real (Terklaim)
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                  Hanya menampilkan stok fisik yang sudah berstatus resmi diklaim dari pengadaan.
                </p>
              </div>

              {/* ACTION BUTTONS */}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloadingPdf || data.length === 0}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    backgroundColor: "#dc2626",
                    color: "#ffffff",
                    border: "none",
                    padding: "9px 16px",
                    borderRadius: "8px",
                    fontWeight: 600,
                    fontSize: "13.5px",
                    cursor: (downloadingPdf || data.length === 0) ? "not-allowed" : "pointer",
                    opacity: (downloadingPdf || data.length === 0) ? 0.6 : 1,
                    transition: "all 0.2s ease",
                  }}
                >
                  <FaFilePdf />
                  {downloadingPdf ? "Menyiapkan PDF..." : "Download PDF"}
                </button>

                <button
                  type="button"
                  onClick={fetchData}
                  title="Muat Ulang Data"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    backgroundColor: "#f8fafc",
                    border: "1px solid #cbd5e1",
                    color: "#334155",
                    padding: "9px 14px",
                    borderRadius: "8px",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  <FaSyncAlt className={loading ? "spin" : ""} /> Refresh
                </button>
              </div>
            </div>

            {/* FILTER ROW */}
            <div
              className="filter-bar-responsive"
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "12px",
                alignItems: "center",
                padding: "14px",
                backgroundColor: "#f8fafc",
                borderRadius: "8px",
                marginBottom: "20px",
                border: "1px solid #f1f5f9",
              }}
            >
              {/* SEARCH */}
              <form
                onSubmit={handleSearchSubmit}
                style={{ display: "flex", alignItems: "center", flex: "1 1 280px", position: "relative" }}
              >
                <FaSearch
                  style={{
                    position: "absolute",
                    left: "12px",
                    color: "#94a3b8",
                    fontSize: "14px",
                  }}
                />
                <input
                  type="text"
                  placeholder="Cari kode atau nama barang..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px 8px 36px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13.5px",
                    backgroundColor: "#fff",
                  }}
                />
              </form>

              {/* FILTER KATEGORI */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>Kategori:</span>
                <select
                  value={kategoriFilter}
                  onChange={(e) => setKategoriFilter(e.target.value)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    backgroundColor: "#fff",
                    fontWeight: 500,
                    color: "#334155",
                  }}
                >
                  <option value="all">Semua Kategori</option>
                  {availableCategories.map((kat) => (
                    <option key={kat} value={kat}>
                      {kat}
                    </option>
                  ))}
                </select>
              </div>

              {(search.trim() || kategoriFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setKategoriFilter("all");
                  }}
                  style={{
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid #e2e8f0",
                    backgroundColor: "#fff",
                    fontSize: "12.5px",
                    color: "#64748b",
                    cursor: "pointer",
                  }}
                >
                  Reset Filter
                </button>
              )}
            </div>

            {/* TABLE */}
            <div className="table-wrapper" style={{ marginTop: 0 }}>
              <table>
                <thead>
                  <tr>
                    <th style={{ width: "50px", textAlign: "center" }}>No</th>
                    <th style={{ width: "120px" }}>Kode Barang</th>
                    <th>Nama Barang</th>
                    <th style={{ width: "170px" }}>Kategori</th>
                    <th style={{ width: "90px", textAlign: "center" }}>Satuan</th>
                    <th style={{ width: "150px", textAlign: "center" }}>Stok Klaim</th>
                    <th style={{ width: "190px" }}>Klaim Terakhir</th>
                    <th>Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="8" style={{ textAlign: "center", padding: "40px 16px", color: "#64748b" }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                          <FaSyncAlt className="spin" style={{ fontSize: "24px", color: "#005826" }} />
                          <span>Memuat inventaris Data ATK...</span>
                        </div>
                      </td>
                    </tr>
                  ) : data.length === 0 ? (
                    <tr>
                      <td colSpan="8" style={{ textAlign: "center", padding: "50px 16px", color: "#64748b" }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                          <FaBoxes style={{ fontSize: "40px", color: "#cbd5e1" }} />
                          <strong style={{ fontSize: "15px", color: "#334155" }}>Belum Ada Data ATK Terklaim</strong>
                          <span style={{ fontSize: "13px", maxWidth: "420px", color: "#64748b" }}>
                            Barang akan otomatis tercatat di halaman ini setelah pengajuan pengadaan Anda disetujui, dibeli, dan diklaim oleh admin.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    data.map((item, idx) => (
                      <tr key={item.barang_id || idx} style={{ transition: "background-color 0.15s" }}>
                        <td style={{ textAlign: "center", color: "#64748b", fontWeight: 600 }}>{idx + 1}</td>
                        <td style={{ fontWeight: 700, color: "#005826", fontFamily: "monospace" }}>
                          {item.kode_barang}
                        </td>
                        <td style={{ fontWeight: 600, color: "#0f172a" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span>{item.nama_barang}</span>
                            {item.total_transaksi_klaim > 1 && (
                              <span
                                style={{
                                  fontSize: "11px",
                                  padding: "2px 6px",
                                  backgroundColor: "#f1f5f9",
                                  color: "#475569",
                                  borderRadius: "4px",
                                  fontWeight: 500,
                                }}
                                title={`${item.total_transaksi_klaim}x pengadaan terklaim`}
                              >
                                {item.total_transaksi_klaim}x klaim
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span
                            style={{
                              display: "inline-block",
                              fontSize: "11.5px",
                              fontWeight: 600,
                              color: "#0369a1",
                              backgroundColor: "#e0f2fe",
                              padding: "3px 8px",
                              borderRadius: "6px",
                            }}
                          >
                            {item.kategori}
                          </span>
                        </td>
                        <td style={{ textAlign: "center", color: "#475569" }}>{item.satuan}</td>
                        <td style={{ textAlign: "center" }}>
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              backgroundColor: "#dcfce7",
                              color: "#15803d",
                              padding: "4px 12px",
                              borderRadius: "20px",
                              fontWeight: 800,
                              fontSize: "14px",
                            }}
                          >
                            <FaCheckCircle style={{ fontSize: "12px" }} />
                            <span>{item.stok_terverifikasi_klaim}</span>
                          </div>
                        </td>
                        <td style={{ fontSize: "12.5px", color: "#334155" }}>
                          {item.tanggal_klaim_format}
                        </td>
                        <td style={{ fontSize: "12.5px", color: "#64748b" }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                            <span style={{ textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", maxWidth: "260px" }}>
                              {item.keterangan || "-"}
                            </span>
                            {Array.isArray(item.riwayat_klaim) && item.riwayat_klaim.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSelectedDetailItem(item)}
                                title="Lihat Riwayat Klaim"
                                style={{
                                  border: "none",
                                  background: "#f1f5f9",
                                  color: "#005826",
                                  padding: "4px 8px",
                                  borderRadius: "6px",
                                  cursor: "pointer",
                                  fontSize: "11.5px",
                                  fontWeight: 600,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                <FaHistory /> Detail
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* FOOTER SUMMARY */}
            {!loading && data.length > 0 && (
              <div
                style={{
                  marginTop: "16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "13px",
                  color: "#64748b",
                  borderTop: "1px solid #f1f5f9",
                  paddingTop: "12px",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                <div>
                  Menampilkan <strong>{data.length}</strong> jenis barang untuk unit <strong>{summary.user_unit}</strong>
                </div>
                <div>
                  Total Stok Terklaim: <strong style={{ color: "#15803d", fontSize: "14px" }}>{summary.total_stok_klaim}</strong> unit barang
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* MODAL RIWAYAT KLAIM DETAIL */}
      {selectedDetailItem && (
        <div
          className="verify-overlay"
          onClick={() => setSelectedDetailItem(null)}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "650px", width: "100%" }}
          >
            {/* MODAL HEADER (STICKY) */}
            <div
              className="modal-header-sticky"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "16px 20px",
                borderBottom: "1px solid #e2e8f0",
                backgroundColor: "#f8fafc",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                  Riwayat Klaim: {selectedDetailItem.nama_barang}
                </h3>
                <span style={{ fontSize: "12px", color: "#64748b" }}>
                  Kode: {selectedDetailItem.kode_barang} &bull; Total Terklaim: {selectedDetailItem.stok_terverifikasi_klaim} {selectedDetailItem.satuan}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailItem(null)}
                aria-label="Tutup detail modal"
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: "20px",
                  color: "#94a3b8",
                  cursor: "pointer",
                  minWidth: "44px",
                  minHeight: "44px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <FaTimes />
              </button>
            </div>

            {/* MODAL BODY (SCROLLABLE) */}
            <div className="modal-body-scroll" style={{ padding: "16px 20px", maxHeight: "420px", overflowY: "auto" }}>
              <div className="table-wrapper" style={{ margin: 0 }}>
                <table style={{ width: "100%", fontSize: "12.5px" }}>
                  <thead>
                    <tr>
                      <th style={{ background: "#005826", color: "#fff", padding: "10px", width: "40px", textAlign: "center" }}>No</th>
                      <th style={{ background: "#005826", color: "#fff", padding: "10px" }}>ID Pengajuan</th>
                      <th style={{ background: "#005826", color: "#fff", padding: "10px" }}>Tahun Akademik</th>
                      <th style={{ background: "#005826", color: "#fff", padding: "10px", textAlign: "center" }}>Jumlah</th>
                      <th style={{ background: "#005826", color: "#fff", padding: "10px" }}>Tanggal Klaim</th>
                      <th style={{ background: "#005826", color: "#fff", padding: "10px" }}>Petugas Klaim</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedDetailItem.riwayat_klaim.map((rk, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ textAlign: "center", padding: "10px" }}>{i + 1}</td>
                        <td style={{ padding: "10px", fontWeight: 600 }}>#{rk.pengajuan_id}</td>
                        <td style={{ padding: "10px" }}>{rk.tahun_akademik}</td>
                        <td style={{ padding: "10px", textAlign: "center", fontWeight: 700, color: "#16a34a" }}>
                          {rk.jumlah_klaim} {selectedDetailItem.satuan}
                        </td>
                        <td style={{ padding: "10px", fontSize: "11.5px" }}>{rk.claimed_at}</td>
                        <td style={{ padding: "10px", fontSize: "11.5px" }}>{rk.claimed_by_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* MODAL FOOTER (STICKY) */}
            <div
              className="modal-footer-sticky"
              style={{
                padding: "12px 20px",
                borderTop: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "flex-end",
                backgroundColor: "#f8fafc",
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedDetailItem(null)}
                style={{
                  padding: "10px 20px",
                  borderRadius: "8px",
                  backgroundColor: "#005826",
                  color: "#fff",
                  border: "none",
                  fontWeight: 600,
                  fontSize: "13.5px",
                  cursor: "pointer",
                  minHeight: "44px",
                }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

