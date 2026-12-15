import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import Swal from "sweetalert2";
import DesktopSidebarToggle from "../components/DesktopSidebarToggle";
import SidebarLogo from "../components/SidebarLogo";
import RoleSwitcher from "../components/RoleSwitcher";
import PeriodeTimer from "../components/PeriodeTimer";
import useSupportUnread from "../hooks/useSupportUnread";
import "../css/layout.css";
import "../css/Barang.css";
import {
  FaBoxes,
  FaWarehouse,
  FaCheckCircle,
  FaExclamationTriangle,
  FaTimesCircle,
  FaFileExcel,
  FaHistory,
  FaSearch,
  FaFilter,
  FaUniversity,
  FaLayerGroup,
  FaDownload,
  FaEye,
  FaTimes,
  FaSyncAlt,
  FaInfoCircle
} from "react-icons/fa";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

const normalizeRole = (role) =>
  String(role || "")
    .toLowerCase()
    .replace(/[\s_]+/g, "");

export default function MonitoringStokReal() {
  const navigate = useNavigate();
  const location = useLocation();

  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;
  const role = normalizeRole(currentUser?.role);
  const token = localStorage.getItem("token");

  const { supportUnreadCount } = useSupportUnread(role === "superadmin" ? "superadmin" : "admin");

  // State Data
  const [data, setData] = useState([]);
  const [summary, setSummary] = useState(null);
  const [unitSummaries, setUnitSummaries] = useState([]);
  const [availableUnits, setAvailableUnits] = useState([]);
  const [availableCategories, setAvailableCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Filter States
  const [unitFilter, setUnitFilter] = useState("all");
  const [kategoriFilter, setKategoriFilter] = useState("all");
  const [kondisiFilter, setKondisiFilter] = useState("all"); // 'all' | 'kosong' | 'kritis' | 'aman'
  const [statusOpnameFilter, setStatusOpnameFilter] = useState("all"); // 'all' | 'sudah' | 'belum'
  const [search, setSearch] = useState("");

  // View Mode: 'unit' (default per-unit view) | 'barang' (flat barang view)
  const [viewMode, setViewMode] = useState("unit");

  // Per-Unit Data & Detail Modal States
  const [dataPerUnit, setDataPerUnit] = useState({});
  const [selectedUnitModal, setSelectedUnitModal] = useState(null);
  const [unitModalSearch, setUnitModalSearch] = useState("");
  const [unitModalKondisi, setUnitModalKondisi] = useState("all");
  const [unitModalSatuan, setUnitModalSatuan] = useState("all");

  // Filtered Unit Summaries
  const effectiveUnitSummaries = useMemo(() => {
    const base = (unitSummaries && unitSummaries.length > 0)
      ? unitSummaries
      : availableUnits.map((u) => ({
          unit: u,
          status_opname: "Belum Opname",
          total_items: 0,
          total_stok_awal: 0,
          total_stok_klaim: 0,
          total_stok_real: 0,
          total_kosong: 0,
          total_kritis: 0,
          total_aman: 0,
          terakhir_diperbarui: null,
        }));

    return base.filter((u) => {
      if (unitFilter !== "all" && u.unit !== unitFilter) return false;
      if (statusOpnameFilter === "sudah" && u.status_opname !== "Sudah Opname") return false;
      if (statusOpnameFilter === "belum" && u.status_opname !== "Belum Opname") return false;
      if (search.trim()) {
        const s = search.toLowerCase();
        const matchUnit = u.unit.toLowerCase().includes(s);
        const unitItems = dataPerUnit[u.unit] || data.filter((it) => it.unit === u.unit);
        const matchBarang = unitItems.some(
          (it) =>
            (it.nama_barang || "").toLowerCase().includes(s) ||
            (it.kode_barang || "").toLowerCase().includes(s)
        );
        if (!matchUnit && !matchBarang) return false;
      }
      return true;
    });
  }, [unitSummaries, availableUnits, unitFilter, statusOpnameFilter, search, dataPerUnit, data]);

  // Items for Selected Unit Modal
  const unitModalItems = useMemo(() => {
    if (!selectedUnitModal) return [];
    const unitName = selectedUnitModal.unit;
    const baseItems = dataPerUnit[unitName] || data.filter((it) => it.unit === unitName);

    return baseItems.filter((item) => {
      if (unitModalSearch.trim()) {
        const s = unitModalSearch.toLowerCase();
        const inNama = (item.nama_barang || "").toLowerCase().includes(s);
        const inKode = (item.kode_barang || "").toLowerCase().includes(s);
        if (!inNama && !inKode) return false;
      }
      if (unitModalKondisi !== "all" && item.status_stok !== unitModalKondisi) {
        return false;
      }
      if (unitModalSatuan !== "all" && (item.satuan || "").toLowerCase() !== unitModalSatuan.toLowerCase()) {
        return false;
      }
      return true;
    });
  }, [selectedUnitModal, dataPerUnit, data, unitModalSearch, unitModalKondisi, unitModalSatuan]);

  // Pagination States for flat barang view
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  const totalPages = Math.ceil(data.length / (itemsPerPage === -1 ? data.length || 1 : itemsPerPage)) || 1;
  const paginatedData = useMemo(() => {
    if (itemsPerPage === -1) return data;
    const start = (currentPage - 1) * itemsPerPage;
    return data.slice(start, start + itemsPerPage);
  }, [data, currentPage, itemsPerPage]);

  // Modal History Klaim
  const [selectedItemHistory, setSelectedItemHistory] = useState(null);

  // Modal Download Scope
  const [exportModalOpen, setExportModalOpen] = useState(false);

  // Menu Sidebar Dinamis Sesuai Role
  const sidebarMenus = useMemo(() => {
    if (role === "superadmin") {
      return [
        { label: "Dashboard Super Admin", to: "/dashboardsuperadmin" },
        { label: "Monitoring Admin & User", to: "/superadmin/monitoring" },
        { label: "Data ATK User", to: "/superadmin/data-atk-user" },
        { label: "Master Data", to: "/superadmin/master-data" },
        { label: "Data Barang", to: "/superadmin/data-barang" },
        { label: "Grafik Belanja", to: "/superadmin/grafik-belanja" },
        { label: "Approval Pengajuan", to: "/approval" },
        { label: "Klaim Barang User", to: "/klaim-barang" },
        { label: "Monitoring Stok Real", to: "/monitoring-stok-real", active: true },
        { label: "Tambah & Kelola User", to: "/tambahuser" },
        { label: "Atur Periode", to: "/periode" },
        { label: "Daftar Barang ATK", to: "/superadmin/daftar-barang" },
        { label: "Stock Opname Barang", to: "/stock-opname" },
        { label: "Support", to: "/support" },
      ];
    } else {
      return [
        { label: "Dashboard Admin", to: "/dashboardadmin" },
        { label: "Verifikasi Pengajuan", to: "/verifikasi" },
        { label: "Klaim Barang User", to: "/klaim-barang" },
        { label: "Monitoring Stok Real", to: "/monitoring-stok-real", active: true },
        { label: "Kelola Barang ATK", to: "/kelola-barang" },
        { label: "Grafik Usulan Barang", to: "/grafik-usulan-barang" },
        { label: "Stock Opname Barang", to: "/stock-opname" },
        { label: "Support", to: "/support" },
      ];
    }
  }, [role]);

  // Load Data dari Backend
  const loadData = async () => {
    if (!token) return;
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (unitFilter && unitFilter !== "all") params.append("unit", unitFilter);
      if (kategoriFilter && kategoriFilter !== "all") params.append("kategori", kategoriFilter);
      if (kondisiFilter && kondisiFilter !== "all") params.append("kondisi_stok", kondisiFilter);
      if (statusOpnameFilter && statusOpnameFilter !== "all") params.append("status_opname", statusOpnameFilter);
      if (search.trim()) params.append("search", search.trim());

      const res = await fetch(`${API_BASE}/monitoring-stok-real?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal memuat data monitoring stok real.");
      }

      setData(json.data || []);
      setDataPerUnit(json.data_per_unit || {});
      setSummary(json.summary || null);
      setUnitSummaries(json.unit_summaries || []);
      if (json.available_units?.length) setAvailableUnits(json.available_units);
      if (json.available_categories?.length) setAvailableCategories(json.available_categories);
    } catch (err) {
      console.error("Error load monitoring stok real:", err);
      Swal.fire("Error", err.message || "Gagal memuat data monitoring.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [unitFilter, kategoriFilter, kondisiFilter, statusOpnameFilter]);

  // Handle Search on Submit or Debounce
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadData();
  };

  const handleResetFilters = () => {
    setUnitFilter("all");
    setKategoriFilter("all");
    setKondisiFilter("all");
    setStatusOpnameFilter("all");
    setSearch("");
    setCurrentPage(1);
  };

  // Download Excel Handler
  const handleDownloadExcel = async (scopeUnit = unitFilter) => {
    try {
      setDownloading(true);
      const params = new URLSearchParams();
      if (scopeUnit && scopeUnit !== "all") {
        params.append("unit", scopeUnit);
      }
      if (kategoriFilter && kategoriFilter !== "all") {
        params.append("kategori", kategoriFilter);
      }
      if (kondisiFilter && kondisiFilter !== "all") {
        params.append("kondisi_stok", kondisiFilter);
      }
      if (statusOpnameFilter && statusOpnameFilter !== "all") {
        params.append("status_opname", statusOpnameFilter);
      }
      if (search.trim()) {
        params.append("search", search.trim());
      }

      const res = await fetch(`${API_BASE}/monitoring-stok-real/export?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        throw new Error("Gagal mengunduh file Excel dari server.");
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;

      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const unitLabel = scopeUnit && scopeUnit !== "all" ? scopeUnit.replace(/\s+/g, "_") : "Semua_Unit_MultiSheet";
      a.download = `Monitoring_Stok_Real_${unitLabel}_${dateStr}.xlsx`;

      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      Swal.fire({
        icon: "success",
        title: "Export Berhasil",
        text: `File Excel stok real (${scopeUnit === "all" ? "Multi-sheet semua unit" : scopeUnit}) berhasil diunduh.`,
        timer: 2000,
        showConfirmButton: false,
      });

      setExportModalOpen(false);
    } catch (err) {
      console.error("Error download excel:", err);
      Swal.fire("Gagal Download", err.message || "Terjadi kesalahan.", "error");
    } finally {
      setDownloading(false);
    }
  };

  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);

  return (
    <div className="layout">
      <DesktopSidebarToggle isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />

      {/* SIDEBAR */}
      {isSidebarOpen && (
        <div
          className="sidebar-overlay open"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
      <aside className={`sidebar ${isSidebarOpen ? "open" : ""}`}>
        <SidebarLogo onClose={() => setIsSidebarOpen(false)} />

        <nav className="sidebar-menu">
          {sidebarMenus.map((m) => {
            const isActive = m.active || location.pathname === m.to;
            const isSupport = m.label === "Support";
            return (
              <div
                key={m.label}
                className={`menu-item ${isActive ? "active" : ""}`}
                style={{ cursor: isActive ? "default" : "pointer" }}
                onClick={() => !isActive && navigate(m.to)}
              >
                <span>{m.label}</span>
                {isSupport && supportUnreadCount > 0 && (
                  <span className="badge-notification">
                    {supportUnreadCount > 99 ? "99+" : supportUnreadCount}
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        <div
          className="logout"
          onClick={() => {
            localStorage.removeItem("user");
            localStorage.removeItem("token");
            window.location.href = "/";
          }}
          style={{ cursor: "pointer" }}
        >
          Log Out
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className={`main ${!isSidebarOpen ? "expanded" : ""}`}>
        <header className={`topbar ${!isSidebarOpen ? "expanded" : ""}`}>
          <div className="topbar-left-wrapper">
            <button
              className={`hamburger-menu ${isSidebarOpen ? "open" : ""}`}
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              aria-label="Toggle navigation menu"
            >
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
            </button>
            <div>
              <div className="topbar-title">Monitoring Real Stok Opname User</div>
              <div className="topbar-sub">
                Pemantauan stok real unit/fakultas (Stok Opname Awal + Stok Masuk dari Klaim Pengadaan)
              </div>
            </div>
          </div>
          <div className="topbar-right">
            <img src="/LogoYarsiFull.jpeg" alt="Logo Universitas YARSI" className="topbar-logo-full" />
            <PeriodeTimer typeFilter="pengajuan" />
            <PeriodeTimer typeFilter="stock_opname" />
            <span style={{ fontSize: 13, color: "#334155" }}>
              Pengguna: <b>{currentUser?.name || "Super Admin"}</b>
            </span>
            <span>Role: </span>
            <RoleSwitcher />
          </div>
        </header>

        <section className="main-content">
          {/* STATS SUMMARY KPI CARDS */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 16,
              marginBottom: 24,
            }}
          >
            {/* Card 1: Total Baris Terdata */}
            <div
              style={{
                background: "#ffffff",
                borderRadius: 16,
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 14,
                  background: "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)",
                  color: "#2563eb",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 22,
                  flexShrink: 0,
                }}
              >
                <FaBoxes />
              </div>
              <div>
                <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Total Item Terdata
                </div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "#0f172a", marginTop: 2, lineHeight: 1.2 }}>
                  {summary ? summary.total_items_terdata.toLocaleString("id-ID") : "-"}
                </div>
                <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
                  Di <strong>{summary ? summary.total_units : "-"}</strong> fakultas / unit
                </div>
              </div>
            </div>

            {/* Card 2: Fakultas Sudah Opname */}
            <div
              style={{
                background: "#ffffff",
                borderRadius: 16,
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 14,
                  background: "linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)",
                  color: "#16a34a",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 22,
                  flexShrink: 0,
                }}
              >
                <FaCheckCircle />
              </div>
              <div>
                <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Fakultas Sudah Opname
                </div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "#16a34a", marginTop: 2, lineHeight: 1.2 }}>
                  {summary ? summary.units_sudah_opname : "-"}
                  <span style={{ fontSize: 15, fontWeight: 600, color: "#94a3b8" }}>
                    {" "}/ {summary ? summary.total_units : "-"}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "#16a34a", marginTop: 4, fontWeight: 600 }}>
                  Memiliki data stock opname
                </div>
              </div>
            </div>

            {/* Card 3: Fakultas Belum Opname */}
            <div
              style={{
                background: "#ffffff",
                borderRadius: 16,
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 14,
                  background: "linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)",
                  color: "#dc2626",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 22,
                  flexShrink: 0,
                }}
              >
                <FaUniversity />
              </div>
              <div>
                <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Fakultas Belum Opname
                </div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "#dc2626", marginTop: 2, lineHeight: 1.2 }}>
                  {summary ? summary.units_belum_opname : "-"}
                </div>
                <div style={{ fontSize: 11, color: "#dc2626", marginTop: 4, fontWeight: 600 }}>
                  Belum kirim data opname
                </div>
              </div>
            </div>

            {/* Card 4: Total Barang Kosong / Kritis */}
            <div
              style={{
                background: "#ffffff",
                borderRadius: 16,
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 14,
                  background: "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)",
                  color: "#d97706",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 22,
                  flexShrink: 0,
                }}
              >
                <FaExclamationTriangle />
              </div>
              <div>
                <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Stok Kosong & Kritis
                </div>
                <div style={{ fontSize: 26, fontWeight: 800, color: "#d97706", marginTop: 2, lineHeight: 1.2 }}>
                  {summary ? ((summary.total_barang_kosong || 0) + (summary.total_barang_kritis || 0)).toLocaleString("id-ID") : "-"}
                </div>
                <div style={{ fontSize: 11, color: "#92400e", marginTop: 4, fontWeight: 600 }}>
                  {summary ? summary.total_barang_kosong : 0} Habis, {summary ? summary.total_barang_kritis : 0} Kritis (≤ 5)
                </div>
              </div>
            </div>
          </div>

          {/* SECTION HEADER & EXPORT TOOLBAR */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 16,
              paddingBottom: 16,
              borderBottom: "1px solid #e2e8f0",
              marginBottom: 16,
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#0f172a" }}>
                  Monitoring Real Stok Opname Fakultas / Unit
                </h2>

                {/* View Switcher Pill */}
                <div
                  style={{
                    display: "inline-flex",
                    background: "#f1f5f9",
                    padding: 3,
                    borderRadius: 10,
                    border: "1px solid #e2e8f0",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("unit")}
                    style={{
                      padding: "6px 14px",
                      borderRadius: 8,
                      border: "none",
                      background: viewMode === "unit" ? "#005826" : "transparent",
                      color: viewMode === "unit" ? "#ffffff" : "#64748b",
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      transition: "all 0.15s",
                      boxShadow: viewMode === "unit" ? "0 2px 4px rgba(0,88,38,0.2)" : "none",
                    }}
                  >
                    <FaUniversity size={12} />
                    Ringkasan Per Unit ({effectiveUnitSummaries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("barang")}
                    style={{
                      padding: "6px 14px",
                      borderRadius: 8,
                      border: "none",
                      background: viewMode === "barang" ? "#005826" : "transparent",
                      color: viewMode === "barang" ? "#ffffff" : "#64748b",
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      transition: "all 0.15s",
                      boxShadow: viewMode === "barang" ? "0 2px 4px rgba(0,88,38,0.2)" : "none",
                    }}
                  >
                    <FaBoxes size={12} />
                    Semua Barang ({data.length})
                  </button>
                </div>
              </div>

              <p style={{ margin: 0, fontSize: 13, color: "#64748b", marginTop: 6 }}>
                Perhitungan Stok Real:{" "}
                <strong style={{ color: "#005826" }}>Stok Opname Awal + Stok Masuk dari Klaim Pengadaan Selesai</strong>
              </p>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setExportModalOpen(true)}
                disabled={downloading}
                style={{
                  padding: "10px 18px",
                  borderRadius: 10,
                  border: "none",
                  background: "linear-gradient(135deg, #15803d 0%, #166534 100%)",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: downloading ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  boxShadow: "0 2px 6px rgba(21, 128, 61, 0.25)",
                }}
                title="Unduh Laporan Excel (.xlsx)"
              >
                <FaFileExcel size={16} />
                {downloading ? "Membuat Excel..." : "Export Excel (.xlsx)"}
              </button>

              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                style={{
                  padding: "10px 16px",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#334155",
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: loading ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                }}
                title="Refresh Data"
              >
                <FaSyncAlt className={loading ? "spin" : ""} size={13} />
                Refresh
              </button>
            </div>
          </div>

          {/* FILTER CONTROLS BAR */}
          <div
            style={{
              padding: "18px 20px",
              background: "#f8fafc",
              borderRadius: 14,
              border: "1px solid #e2e8f0",
              marginBottom: 20,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 14,
              alignItems: "flex-end",
            }}
          >
            {/* Filter 1: Dropdown Unit/Fakultas */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Fakultas / Unit:
              </label>
              <select
                value={unitFilter}
                onChange={(e) => {
                  setUnitFilter(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  fontSize: 13,
                  background: "#ffffff",
                  outline: "none",
                  fontWeight: 500,
                  color: "#1e293b",
                }}
              >
                <option value="all">Semua Unit / Fakultas ({availableUnits.length})</option>
                {availableUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter 2: Satuan / Kategori (hanya untuk view barang) */}
            {viewMode === "barang" && (
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Satuan / Kategori:
                </label>
                <select
                  value={kategoriFilter}
                  onChange={(e) => {
                    setKategoriFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    fontSize: 13,
                    background: "#ffffff",
                    outline: "none",
                    fontWeight: 500,
                    color: "#1e293b",
                  }}
                >
                  <option value="all">Semua Satuan ({availableCategories.length})</option>
                  {availableCategories.map((c) => (
                    <option key={c} value={c.toLowerCase()}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Filter 3: Kondisi Stok */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Kondisi Stok:
              </label>
              <select
                value={kondisiFilter}
                onChange={(e) => {
                  setKondisiFilter(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  fontSize: 13,
                  background: "#ffffff",
                  outline: "none",
                  fontWeight: 500,
                  color: "#1e293b",
                }}
              >
                <option value="all">Semua Kondisi</option>
                <option value="kosong">Stok Kosong (0)</option>
                <option value="kritis">Stok Kritis (1 - 5)</option>
                <option value="aman">Stok Aman (&gt; 5)</option>
              </select>
            </div>

            {/* Filter 4: Status Opname */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Status Opname Unit:
              </label>
              <select
                value={statusOpnameFilter}
                onChange={(e) => {
                  setStatusOpnameFilter(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  fontSize: 13,
                  background: "#ffffff",
                  outline: "none",
                  fontWeight: 500,
                  color: "#1e293b",
                }}
              >
                <option value="all">Semua Status Opname</option>
                <option value="sudah">Sudah Opname</option>
                <option value="belum">Belum Opname</option>
              </select>
            </div>

            {/* Filter 5: Search Bar */}
            <div style={{ minWidth: 200 }}>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Cari Unit / Barang:
              </label>
              <form onSubmit={handleSearchSubmit} style={{ display: "flex", gap: 6 }}>
                <input
                  type="text"
                  placeholder={viewMode === "unit" ? "Nama unit atau barang..." : "Nama barang atau SKU..."}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    fontSize: 13,
                    background: "#ffffff",
                    outline: "none",
                  }}
                />
                <button
                  type="submit"
                  style={{
                    padding: "9px 16px",
                    borderRadius: 8,
                    border: "none",
                    background: "#1e40af",
                    color: "#ffffff",
                    cursor: "pointer",
                    fontWeight: 700,
                    fontSize: 13,
                    whiteSpace: "nowrap",
                  }}
                >
                  Cari
                </button>
              </form>
            </div>

            {/* Tombol Reset Filter */}
            <div>
              <button
                type="button"
                onClick={handleResetFilters}
                style={{
                  width: "100%",
                  padding: "9px 14px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#64748b",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                Reset Filter
              </button>
            </div>
          </div>

          {/* DATA TABLE CONTAINER */}
          <div
            style={{
              border: "1px solid #e2e8f0",
              borderRadius: 14,
              overflow: "hidden",
              background: "#ffffff",
              boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
            }}
          >
            {loading ? (
              <div style={{ textAlign: "center", padding: "60px 0", color: "#64748b" }}>
                <div style={{ fontSize: 28, marginBottom: 8 }}>⏳</div>
                <div style={{ fontWeight: 600 }}>Memuat data monitoring stok real...</div>
              </div>
            ) : viewMode === "unit" ? (
              /* ========================================================= */
              /* TABEL UTAMA: TAMPILAN PER FAKULTAS / UNIT                 */
              /* ========================================================= */
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, margin: 0 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 45, textAlign: "center" }}>No</th>
                      <th style={{ textAlign: "left", minWidth: 190 }}>Fakultas / Unit</th>
                      <th style={{ textAlign: "center", width: 130 }}>Status Opname</th>
                      <th style={{ textAlign: "center", width: 110 }}>Total Barang</th>
                      <th style={{ textAlign: "center", minWidth: 230 }}>Ringkasan Kondisi Stok</th>
                      <th style={{ textAlign: "right", width: 120 }}>Stok Awal Fisik</th>
                      <th style={{ textAlign: "right", width: 130 }}>Stok Masuk (Klaim)</th>
                      <th style={{ textAlign: "right", width: 130 }}>Total Stok Real</th>
                      <th style={{ textAlign: "center", width: 140 }}>Terakhir Diperbarui</th>
                      <th style={{ textAlign: "center", width: 190 }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {effectiveUnitSummaries.length === 0 ? (
                      <tr>
                        <td colSpan={10} style={{ textAlign: "center", padding: "40px 20px", color: "#64748b" }}>
                          Tidak ada unit / fakultas yang cocok dengan filter.
                        </td>
                      </tr>
                    ) : (
                      effectiveUnitSummaries.map((u, idx) => {
                        const isSudah = u.status_opname === "Sudah Opname";
                        const totalReal = Number(u.total_stok_real || 0);
                        const totalAwal = Number(u.total_stok_awal || 0);
                        const totalKlaim = Number(u.total_stok_klaim || 0);

                        return (
                          <tr
                            key={u.unit}
                            style={{
                              borderBottom: "1px solid #f1f5f9",
                              transition: "background 0.15s",
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = "#f8fafc")}
                            onMouseLeave={(e) => (e.currentTarget.style.background = "#ffffff")}
                          >
                            {/* No */}
                            <td style={{ padding: "14px 10px", textAlign: "center", color: "#94a3b8", fontWeight: 600 }}>
                              {idx + 1}
                            </td>

                            {/* Nama Unit / Fakultas */}
                            <td style={{ padding: "14px 16px" }}>
                              <div style={{ fontWeight: 800, color: "#0f172a", fontSize: 14 }}>
                                {u.unit}
                              </div>
                              <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                                Universitas YARSI
                              </div>
                            </td>

                            {/* Status Opname Badge */}
                            <td style={{ padding: "14px 10px", textAlign: "center" }}>
                              {isSudah ? (
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    padding: "4px 10px",
                                    borderRadius: 999,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    background: "#f0fdf4",
                                    color: "#16a34a",
                                    border: "1px solid #bbf7d0",
                                  }}
                                >
                                  <FaCheckCircle size={11} /> Sudah Opname
                                </span>
                              ) : (
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    padding: "4px 10px",
                                    borderRadius: 999,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    background: "#fef3c7",
                                    color: "#d97706",
                                    border: "1px solid #fde68a",
                                  }}
                                >
                                  ⏳ Belum Opname
                                </span>
                              )}
                            </td>

                            {/* Total Barang Terdata */}
                            <td style={{ padding: "14px 10px", textAlign: "center" }}>
                              <span
                                style={{
                                  fontWeight: 700,
                                  color: "#1e293b",
                                  background: "#f1f5f9",
                                  padding: "4px 10px",
                                  borderRadius: 8,
                                  fontSize: 12,
                                }}
                              >
                                {u.total_items} Item
                              </span>
                            </td>

                            {/* Ringkasan Kondisi Stok (3 Mini Badges) */}
                            <td style={{ padding: "14px 12px", textAlign: "center" }}>
                              <div style={{ display: "flex", justifyContent: "center", gap: 6, flexWrap: "wrap" }}>
                                <span
                                  style={{
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    background: "#fee2e2",
                                    color: "#991b1b",
                                    border: "1px solid #fca5a5",
                                  }}
                                  title={`${u.total_kosong} jenis barang stok habis`}
                                >
                                  🔴 {u.total_kosong} Habis
                                </span>
                                <span
                                  style={{
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    background: "#fef3c7",
                                    color: "#92400e",
                                    border: "1px solid #fcd34d",
                                  }}
                                  title={`${u.total_kritis} jenis barang stok kritis (≤ 5)`}
                                >
                                  🟡 {u.total_kritis} Kritis
                                </span>
                                <span
                                  style={{
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    background: "#ecfdf5",
                                    color: "#065f46",
                                    border: "1px solid #a7f3d0",
                                  }}
                                  title={`${u.total_aman} jenis barang stok aman`}
                                >
                                  🟢 {u.total_aman} Aman
                                </span>
                              </div>
                            </td>

                            {/* Stok Awal Fisik */}
                            <td style={{ padding: "14px 14px", textAlign: "right", color: "#475569", fontWeight: 600 }}>
                              {totalAwal.toLocaleString("id-ID")}
                            </td>

                            {/* Stok Masuk Klaim */}
                            <td style={{ padding: "14px 14px", textAlign: "right" }}>
                              {totalKlaim > 0 ? (
                                <span
                                  style={{
                                    display: "inline-block",
                                    padding: "2px 8px",
                                    borderRadius: 6,
                                    background: "#f0fdf4",
                                    color: "#15803d",
                                    fontWeight: 700,
                                    fontSize: 12,
                                    border: "1px solid #bbf7d0",
                                  }}
                                >
                                  +{totalKlaim.toLocaleString("id-ID")}
                                </span>
                              ) : (
                                <span style={{ color: "#94a3b8" }}>0</span>
                              )}
                            </td>

                            {/* Total Stok Real */}
                            <td style={{ padding: "14px 14px", textAlign: "right" }}>
                              <span
                                style={{
                                  fontSize: 15,
                                  fontWeight: 800,
                                  color: totalReal === 0 ? "#dc2626" : "#0f172a",
                                }}
                              >
                                {totalReal.toLocaleString("id-ID")}
                              </span>
                            </td>

                            {/* Terakhir Diperbarui */}
                            <td style={{ padding: "14px 10px", textAlign: "center", fontSize: 11, color: "#64748b" }}>
                              {u.terakhir_diperbarui || "-"}
                            </td>

                            {/* Aksi: Lihat Rincian Barang & Export */}
                            <td style={{ padding: "14px 12px", textAlign: "center" }}>
                              <div style={{ display: "flex", justifyContent: "center", gap: 6 }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedUnitModal(u);
                                    setUnitModalSearch("");
                                    setUnitModalKondisi("all");
                                    setUnitModalSatuan("all");
                                  }}
                                  style={{
                                    padding: "7px 12px",
                                    borderRadius: 8,
                                    border: "1px solid #2563eb",
                                    background: "#eff6ff",
                                    color: "#1d4ed8",
                                    cursor: "pointer",
                                    fontSize: 12,
                                    fontWeight: 700,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 6,
                                    transition: "all 0.15s",
                                    whiteSpace: "nowrap",
                                  }}
                                  title={`Buka rincian barang stok opname ${u.unit}`}
                                >
                                  <FaBoxes size={12} />
                                  Lihat Rincian ({u.total_items})
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDownloadExcel(u.unit)}
                                  disabled={downloading}
                                  style={{
                                    padding: "7px 10px",
                                    borderRadius: 8,
                                    border: "1px solid #86efac",
                                    background: "#f0fdf4",
                                    color: "#166534",
                                    cursor: downloading ? "not-allowed" : "pointer",
                                    fontSize: 12,
                                    fontWeight: 700,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                  }}
                                  title={`Export Excel khusus unit ${u.unit}`}
                                >
                                  <FaFileExcel size={12} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              /* ========================================================= */
              /* TABEL ALTERNATIF: SEMUA BARANG TERINCI (FLAT)             */
              /* ========================================================= */
              data.length === 0 ? (
                <div style={{ textAlign: "center", padding: "50px 20px", color: "#64748b" }}>
                  <div style={{ fontSize: 32, marginBottom: 8 }}>📦</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: "#334155" }}>
                    Tidak ada data stok yang sesuai dengan filter
                  </div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>
                    Coba ubah kombinasi filter atau reset kata kunci pencarian.
                  </div>
                  <button
                    onClick={handleResetFilters}
                    style={{
                      marginTop: 14,
                      padding: "8px 16px",
                      borderRadius: 8,
                      border: "1px solid #2563eb",
                      background: "#eff6ff",
                      color: "#2563eb",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Reset Semua Filter
                  </button>
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, margin: 0 }}>
                    <thead>
                      <tr>
                        <th style={{ width: 45, textAlign: "center" }}>No</th>
                        <th style={{ textAlign: "left", minWidth: 170 }}>Fakultas / Unit</th>
                        <th style={{ textAlign: "center", width: 100 }}>Kode</th>
                        <th style={{ textAlign: "left", minWidth: 180 }}>Nama Barang</th>
                        <th style={{ textAlign: "center", width: 80 }}>Satuan</th>
                        <th style={{ textAlign: "right", width: 120 }}>Stok Awal</th>
                        <th style={{ textAlign: "right", width: 130 }}>Stok Masuk (Klaim)</th>
                        <th style={{ textAlign: "right", width: 130 }}>Total Stok Real</th>
                        <th style={{ textAlign: "center", width: 120 }}>Status Stok</th>
                        <th style={{ textAlign: "center", width: 140 }}>Terakhir Diperbarui</th>
                        <th style={{ textAlign: "center", width: 90 }}>Riwayat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedData.map((item, index) => {
                        const globalIdx = (currentPage - 1) * (itemsPerPage === -1 ? 0 : itemsPerPage) + index + 1;
                        const stokReal = Number(item.total_stok_real || 0);
                        const stokAwal = Number(item.stok_opname_awal || 0);
                        const stokKlaim = Number(item.stok_masuk_klaim || 0);

                        let statusBadge = null;
                        if (stokReal === 0) {
                          statusBadge = (
                            <span
                              style={{
                                display: "inline-block",
                                padding: "3px 8px",
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 700,
                                background: "#fee2e2",
                                color: "#991b1b",
                                border: "1px solid #fca5a5",
                              }}
                            >
                              🔴 Habis (0)
                            </span>
                          );
                        } else if (stokReal <= 5) {
                          statusBadge = (
                            <span
                              style={{
                                display: "inline-block",
                                padding: "3px 8px",
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 700,
                                background: "#fef3c7",
                                color: "#92400e",
                                border: "1px solid #fcd34d",
                              }}
                            >
                              🟡 Kritis ({stokReal})
                            </span>
                          );
                        } else {
                          statusBadge = (
                            <span
                              style={{
                                display: "inline-block",
                                padding: "3px 8px",
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 700,
                                background: "#ecfdf5",
                                color: "#065f46",
                                border: "1px solid #a7f3d0",
                              }}
                            >
                              🟢 Aman ({stokReal})
                            </span>
                          );
                        }

                        return (
                          <tr
                            key={`${item.unit}_${item.barang_id}_${globalIdx}`}
                            style={{ borderBottom: "1px solid #f1f5f9" }}
                          >
                            {/* No */}
                            <td style={{ padding: "12px 10px", textAlign: "center", color: "#94a3b8", fontWeight: 600 }}>
                              {globalIdx}
                            </td>

                            {/* Nama Unit / Fakultas */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ fontWeight: 700, color: "#0f172a", fontSize: 13 }}>
                                {item.unit}
                              </div>
                              <div style={{ fontSize: 11, marginTop: 2 }}>
                                {item.status_opname === "Sudah Opname" ? (
                                  <span style={{ color: "#16a34a", fontWeight: 600 }}>✓ Telah Opname</span>
                                ) : (
                                  <span style={{ color: "#d97706", fontWeight: 600 }}>⏳ Belum Opname</span>
                                )}
                              </div>
                            </td>

                            {/* Kode SKU */}
                            <td style={{ padding: "12px 10px", textAlign: "center" }}>
                              <span
                                style={{
                                  fontFamily: "monospace",
                                  fontSize: 12,
                                  color: "#334155",
                                  background: "#f1f5f9",
                                  padding: "2px 6px",
                                  borderRadius: 4,
                                  fontWeight: 600,
                                }}
                              >
                                {item.kode_barang}
                              </span>
                            </td>

                            {/* Nama Barang */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ fontWeight: 600, color: "#1e293b" }}>
                                {item.nama_barang}
                              </div>
                            </td>

                            {/* Satuan */}
                            <td style={{ padding: "12px 10px", textAlign: "center" }}>
                              <span
                                style={{
                                  fontSize: 12,
                                  color: "#475569",
                                  background: "#f8fafc",
                                  padding: "2px 8px",
                                  borderRadius: 6,
                                  border: "1px solid #e2e8f0",
                                  fontWeight: 600,
                                }}
                              >
                                {item.satuan}
                              </span>
                            </td>

                            {/* Stok Opname Awal */}
                            <td style={{ padding: "12px 14px", textAlign: "right", color: "#475569", fontWeight: 600 }}>
                              {stokAwal.toLocaleString("id-ID")}
                            </td>

                            {/* Stok Masuk (Klaim) */}
                            <td style={{ padding: "12px 14px", textAlign: "right" }}>
                              {stokKlaim > 0 ? (
                                <span
                                  style={{
                                    display: "inline-block",
                                    padding: "2px 8px",
                                    borderRadius: 6,
                                    background: "#f0fdf4",
                                    color: "#15803d",
                                    fontWeight: 700,
                                    fontSize: 12,
                                    border: "1px solid #bbf7d0",
                                  }}
                                >
                                  +{stokKlaim.toLocaleString("id-ID")}
                                </span>
                              ) : (
                                <span style={{ color: "#94a3b8" }}>0</span>
                              )}
                            </td>

                            {/* Total Stok Real Saat Ini */}
                            <td style={{ padding: "12px 14px", textAlign: "right" }}>
                              <span
                                style={{
                                  fontSize: 15,
                                  fontWeight: 800,
                                  color:
                                    stokReal === 0
                                      ? "#dc2626"
                                      : stokReal <= 5
                                      ? "#d97706"
                                      : "#0f172a",
                                }}
                              >
                                {stokReal.toLocaleString("id-ID")}
                              </span>
                            </td>

                            {/* Status Stok */}
                            <td style={{ padding: "12px 10px", textAlign: "center" }}>
                              {statusBadge}
                            </td>

                            {/* Terakhir Diperbarui */}
                            <td style={{ padding: "12px 10px", textAlign: "center", fontSize: 11, color: "#64748b" }}>
                              {item.terakhir_diperbarui || "-"}
                            </td>

                            {/* Tombol Detail Riwayat Klaim */}
                            <td style={{ padding: "12px 10px", textAlign: "center" }}>
                              {item.has_claims ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedItemHistory(item)}
                                  style={{
                                    padding: "4px 10px",
                                    borderRadius: 6,
                                    border: "1px solid #93c5fd",
                                    background: "#eff6ff",
                                    color: "#1d4ed8",
                                    cursor: "pointer",
                                    fontSize: 11,
                                    fontWeight: 700,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                  }}
                                  title="Lihat Riwayat Klaim Barang Ini"
                                >
                                  <FaHistory size={11} />
                                  {item.claim_count}x
                                </button>
                              ) : (
                                <span style={{ fontSize: 11, color: "#cbd5e1" }}>-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {/* PAGINATION TOOLBAR (untuk flat barang view) */}
            {viewMode === "barang" && data.length > 0 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                  padding: "14px 20px",
                  borderTop: "1px solid #e2e8f0",
                  background: "#f8fafc",
                  fontSize: 13,
                }}
              >
                {/* Info Count */}
                <div style={{ color: "#64748b" }}>
                  Menampilkan{" "}
                  <strong>
                    {itemsPerPage === -1
                      ? `1 - ${data.length}`
                      : `${(currentPage - 1) * itemsPerPage + 1} - ${Math.min(currentPage * itemsPerPage, data.length)}`}
                  </strong>{" "}
                  dari <strong>{data.length}</strong> data stok real
                </div>

                {/* Controls */}
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  {/* Per Page Select */}
                  <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#64748b" }}>
                    <span>Tampilkan:</span>
                    <select
                      value={itemsPerPage}
                      onChange={(e) => {
                        setItemsPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      style={{
                        padding: "4px 8px",
                        borderRadius: 6,
                        border: "1px solid #cbd5e1",
                        background: "#ffffff",
                        fontSize: 12,
                      }}
                    >
                      <option value={15}>15</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                      <option value={-1}>Semua</option>
                    </select>
                  </div>

                  {/* Page Navigation */}
                  {itemsPerPage !== -1 && totalPages > 1 && (
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <button
                        type="button"
                        disabled={currentPage === 1}
                        onClick={() => setCurrentPage(1)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 6,
                          border: "1px solid #cbd5e1",
                          background: currentPage === 1 ? "#f1f5f9" : "#ffffff",
                          color: currentPage === 1 ? "#94a3b8" : "#334155",
                          cursor: currentPage === 1 ? "not-allowed" : "pointer",
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        «
                      </button>
                      <button
                        type="button"
                        disabled={currentPage === 1}
                        onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 6,
                          border: "1px solid #cbd5e1",
                          background: currentPage === 1 ? "#f1f5f9" : "#ffffff",
                          color: currentPage === 1 ? "#94a3b8" : "#334155",
                          cursor: currentPage === 1 ? "not-allowed" : "pointer",
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        ‹
                      </button>

                      <span style={{ padding: "0 8px", color: "#334155", fontWeight: 700 }}>
                        {currentPage} / {totalPages}
                      </span>

                      <button
                        type="button"
                        disabled={currentPage === totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 6,
                          border: "1px solid #cbd5e1",
                          background: currentPage === totalPages ? "#f1f5f9" : "#ffffff",
                          color: currentPage === totalPages ? "#94a3b8" : "#334155",
                          cursor: currentPage === totalPages ? "not-allowed" : "pointer",
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        ›
                      </button>
                      <button
                        type="button"
                        disabled={currentPage === totalPages}
                        onClick={() => setCurrentPage(totalPages)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 6,
                          border: "1px solid #cbd5e1",
                          background: currentPage === totalPages ? "#f1f5f9" : "#ffffff",
                          color: currentPage === totalPages ? "#94a3b8" : "#334155",
                          cursor: currentPage === totalPages ? "not-allowed" : "pointer",
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        »
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* ========================================================= */}
      {/* MODAL KHUSUS: RINCIAN BARANG STOK REAL PER UNIT           */}
      {/* ========================================================= */}
      {selectedUnitModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(15, 23, 42, 0.7)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedUnitModal(null);
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 20,
              width: "100%",
              maxWidth: 1040,
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.3)",
              display: "flex",
              flexDirection: "column",
              maxHeight: "90vh",
              overflow: "hidden",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "18px 24px",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "linear-gradient(to right, #f8fafc, #ffffff)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 12,
                    background: "#eff6ff",
                    color: "#2563eb",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 22,
                  }}
                >
                  <FaWarehouse />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#0f172a" }}>
                      Rincian Stok Real: {selectedUnitModal.unit}
                    </h3>
                    {selectedUnitModal.status_opname === "Sudah Opname" ? (
                      <span
                        style={{
                          padding: "3px 10px",
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background: "#f0fdf4",
                          color: "#16a34a",
                          border: "1px solid #bbf7d0",
                        }}
                      >
                        ✓ Sudah Opname
                      </span>
                    ) : (
                      <span
                        style={{
                          padding: "3px 10px",
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          background: "#fef3c7",
                          color: "#d97706",
                          border: "1px solid #fde68a",
                        }}
                      >
                        ⏳ Belum Opname
                      </span>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: 12, color: "#64748b", marginTop: 3 }}>
                    Daftar stok fisik hasil opname awal ditambah mutasi klaim pengadaan disetujui
                  </p>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => handleDownloadExcel(selectedUnitModal.unit)}
                  disabled={downloading}
                  style={{
                    padding: "8px 14px",
                    borderRadius: 8,
                    border: "1px solid #86efac",
                    background: "#f0fdf4",
                    color: "#166534",
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: downloading ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                  title="Download Excel khusus unit ini"
                >
                  <FaFileExcel size={14} />
                  Export Unit (.xlsx)
                </button>
                <button
                  onClick={() => setSelectedUnitModal(null)}
                  style={{
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    color: "#94a3b8",
                    fontSize: 20,
                    padding: 6,
                    borderRadius: 8,
                  }}
                  title="Tutup Modal"
                >
                  <FaTimes />
                </button>
              </div>
            </div>

            {/* Modal Quick Stats Pills */}
            <div
              style={{
                padding: "12px 24px",
                background: "#f8fafc",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                fontSize: 13,
              }}
            >
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <div style={{ color: "#475569" }}>
                  Total Item: <strong>{selectedUnitModal.total_items}</strong>
                </div>
                <div style={{ color: "#991b1b" }}>
                  🔴 Habis: <strong>{selectedUnitModal.total_kosong}</strong>
                </div>
                <div style={{ color: "#92400e" }}>
                  🟡 Kritis: <strong>{selectedUnitModal.total_kritis}</strong>
                </div>
                <div style={{ color: "#065f46" }}>
                  🟢 Aman: <strong>{selectedUnitModal.total_aman}</strong>
                </div>
              </div>
              <div style={{ color: "#0f172a" }}>
                Total Stok Real:{" "}
                <strong style={{ color: "#005826", fontSize: 15 }}>
                  {Number(selectedUnitModal.total_stok_real || 0).toLocaleString("id-ID")}
                </strong>
              </div>
            </div>

            {/* Modal Filter Toolbar */}
            <div
              style={{
                padding: "12px 24px",
                background: "#ffffff",
                borderBottom: "1px solid #f1f5f9",
                display: "flex",
                gap: 12,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <div style={{ flex: 1, minWidth: 200 }}>
                <input
                  type="text"
                  placeholder="Cari nama barang atau kode SKU..."
                  value={unitModalSearch}
                  onChange={(e) => setUnitModalSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    fontSize: 13,
                    outline: "none",
                  }}
                />
              </div>

              <select
                value={unitModalKondisi}
                onChange={(e) => setUnitModalKondisi(e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  fontSize: 13,
                  background: "#ffffff",
                  outline: "none",
                }}
              >
                <option value="all">Semua Kondisi</option>
                <option value="kosong">🔴 Stok Kosong (0)</option>
                <option value="kritis">🟡 Stok Kritis (1 - 5)</option>
                <option value="aman">🟢 Stok Aman (&gt; 5)</option>
              </select>

              <select
                value={unitModalSatuan}
                onChange={(e) => setUnitModalSatuan(e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  fontSize: 13,
                  background: "#ffffff",
                  outline: "none",
                }}
              >
                <option value="all">Semua Satuan</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {(unitModalSearch || unitModalKondisi !== "all" || unitModalSatuan !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setUnitModalSearch("");
                    setUnitModalKondisi("all");
                    setUnitModalSatuan("all");
                  }}
                  style={{
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#64748b",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  Reset
                </button>
              )}
            </div>

            {/* Modal Table Body */}
            <div style={{ flex: 1, overflowY: "auto", overflowX: "auto", padding: "0 24px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, margin: 0 }}>
                <thead>
                  <tr style={{ position: "sticky", top: 0, zIndex: 2 }}>
                    <th style={{ width: 45, textAlign: "center" }}>No</th>
                    <th style={{ textAlign: "center", width: 95 }}>Kode</th>
                    <th style={{ textAlign: "left", minWidth: 200 }}>Nama Barang</th>
                    <th style={{ textAlign: "center", width: 80 }}>Satuan</th>
                    <th style={{ textAlign: "right", width: 110 }}>Stok Awal</th>
                    <th style={{ textAlign: "right", width: 120 }}>Masuk Klaim</th>
                    <th style={{ textAlign: "right", width: 120 }}>Stok Real</th>
                    <th style={{ textAlign: "center", width: 115 }}>Status</th>
                    <th style={{ textAlign: "center", width: 85 }}>Riwayat</th>
                  </tr>
                </thead>
                <tbody>
                  {unitModalItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: "center", padding: "40px 20px", color: "#64748b" }}>
                        Tidak ada barang yang cocok dengan pencarian di unit ini.
                      </td>
                    </tr>
                  ) : (
                    unitModalItems.map((item, idx) => {
                      const stokReal = Number(item.total_stok_real || 0);
                      const stokAwal = Number(item.stok_opname_awal || 0);
                      const stokKlaim = Number(item.stok_masuk_klaim || 0);

                      let badge = null;
                      if (stokReal === 0) {
                        badge = (
                          <span style={{ padding: "2px 6px", borderRadius: 4, fontSize: 11, fontWeight: 700, background: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5" }}>
                            🔴 Habis (0)
                          </span>
                        );
                      } else if (stokReal <= 5) {
                        badge = (
                          <span style={{ padding: "2px 6px", borderRadius: 4, fontSize: 11, fontWeight: 700, background: "#fef3c7", color: "#92400e", border: "1px solid #fcd34d" }}>
                            🟡 Kritis ({stokReal})
                          </span>
                        );
                      } else {
                        badge = (
                          <span style={{ padding: "2px 6px", borderRadius: 4, fontSize: 11, fontWeight: 700, background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0" }}>
                            🟢 Aman ({stokReal})
                          </span>
                        );
                      }

                      return (
                        <tr key={`${item.barang_id}_${idx}`} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "10px", textAlign: "center", color: "#94a3b8" }}>{idx + 1}</td>
                          <td style={{ padding: "10px", textAlign: "center" }}>
                            <span style={{ fontFamily: "monospace", fontSize: 12, color: "#334155", background: "#f1f5f9", padding: "2px 5px", borderRadius: 4, fontWeight: 600 }}>
                              {item.kode_barang}
                            </span>
                          </td>
                          <td style={{ padding: "10px 12px", fontWeight: 600, color: "#1e293b" }}>{item.nama_barang}</td>
                          <td style={{ padding: "10px", textAlign: "center", color: "#64748b" }}>{item.satuan}</td>
                          <td style={{ padding: "10px 12px", textAlign: "right", color: "#475569" }}>{stokAwal.toLocaleString("id-ID")}</td>
                          <td style={{ padding: "10px 12px", textAlign: "right" }}>
                            {stokKlaim > 0 ? (
                              <span style={{ padding: "2px 6px", borderRadius: 4, background: "#f0fdf4", color: "#15803d", fontWeight: 700, fontSize: 11 }}>
                                +{stokKlaim.toLocaleString("id-ID")}
                              </span>
                            ) : (
                              <span style={{ color: "#94a3b8" }}>0</span>
                            )}
                          </td>
                          <td style={{ padding: "10px 12px", textAlign: "right" }}>
                            <span style={{ fontWeight: 800, fontSize: 14, color: stokReal === 0 ? "#dc2626" : stokReal <= 5 ? "#d97706" : "#0f172a" }}>
                              {stokReal.toLocaleString("id-ID")}
                            </span>
                          </td>
                          <td style={{ padding: "10px", textAlign: "center" }}>{badge}</td>
                          <td style={{ padding: "10px", textAlign: "center" }}>
                            {item.has_claims ? (
                              <button
                                type="button"
                                onClick={() => setSelectedItemHistory(item)}
                                style={{
                                  padding: "3px 8px",
                                  borderRadius: 6,
                                  border: "1px solid #93c5fd",
                                  background: "#eff6ff",
                                  color: "#1d4ed8",
                                  cursor: "pointer",
                                  fontSize: 11,
                                  fontWeight: 700,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 3,
                                }}
                                title="Lihat riwayat klaim barang ini"
                              >
                                <FaHistory size={10} /> {item.claim_count}x
                              </button>
                            ) : (
                              <span style={{ color: "#cbd5e1", fontSize: 11 }}>-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: "14px 24px",
                borderTop: "1px solid #e2e8f0",
                background: "#f8fafc",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ fontSize: 12, color: "#64748b" }}>
                Menampilkan <strong>{unitModalItems.length}</strong> dari <strong>{selectedUnitModal.total_items}</strong> barang di unit {selectedUnitModal.unit}
              </div>
              <button
                type="button"
                onClick={() => setSelectedUnitModal(null)}
                style={{
                  padding: "8px 18px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#334155",
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: RIWAYAT KLAIM BARANG (AUDIT TRAIL)               */}
      {/* ========================================================= */}
      {selectedItemHistory && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(15, 23, 42, 0.75)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10050,
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedItemHistory(null);
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 18,
              width: "100%",
              maxWidth: 640,
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              display: "flex",
              flexDirection: "column",
              maxHeight: "85vh",
              overflow: "hidden",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "18px 24px",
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
                    width: 42,
                    height: 42,
                    borderRadius: 10,
                    background: "#f0fdf4",
                    color: "#16a34a",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                  }}
                >
                  <FaHistory />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "#0f172a" }}>
                    Riwayat Klaim Pengadaan
                  </h3>
                  <p style={{ margin: 0, fontSize: 12, color: "#64748b", marginTop: 2 }}>
                    {selectedItemHistory.nama_barang} ({selectedItemHistory.kode_barang}) - {selectedItemHistory.unit}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedItemHistory(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "#94a3b8",
                  fontSize: 18,
                  padding: 6,
                }}
              >
                <FaTimes />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1 }}>
              <div
                style={{
                  background: "#f8fafc",
                  padding: "12px 16px",
                  borderRadius: 10,
                  marginBottom: 16,
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 13,
                  border: "1px solid #e2e8f0",
                }}
              >
                <div>
                  <span style={{ color: "#64748b" }}>Stok Opname Awal: </span>
                  <strong>{selectedItemHistory.stok_opname_awal} {selectedItemHistory.satuan}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748b" }}>Total Masuk Klaim: </span>
                  <strong style={{ color: "#16a34a" }}>+{selectedItemHistory.stok_masuk_klaim} {selectedItemHistory.satuan}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748b" }}>Total Stok Real: </span>
                  <strong style={{ color: "#1e40af" }}>{selectedItemHistory.total_stok_real} {selectedItemHistory.satuan}</strong>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {selectedItemHistory.claim_history?.map((ch, idx) => (
                  <div
                    key={idx}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: 10,
                      padding: "12px 14px",
                      background: "#ffffff",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: 13, color: "#1e293b" }}>
                        Pengajuan #{ch.pengajuan_id} ({ch.tahun_akademik})
                      </span>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 800,
                          color: "#16a34a",
                          background: "#f0fdf4",
                          padding: "2px 8px",
                          borderRadius: 6,
                        }}
                      >
                        +{ch.qty_klaim} {ch.satuan}
                      </span>
                    </div>

                    <div style={{ fontSize: 12, color: "#64748b", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                      <div>👤 Pemohon: <strong>{ch.pemohon}</strong></div>
                      <div>🛡️ Admin Pengklaim: <strong>{ch.claimed_by_name}</strong></div>
                      <div>📅 Tanggal Disetujui: {ch.approved_at}</div>
                      <div>✅ Tanggal Klaim: {ch.claimed_at}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: "14px 24px",
                borderTop: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "flex-end",
                background: "#f8fafc",
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedItemHistory(null)}
                style={{
                  padding: "8px 18px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#334155",
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: PILIHAN SCOPE DOWNLOAD EXCEL (.XLSX)            */}
      {/* ========================================================= */}
      {exportModalOpen && (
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
            if (e.target === e.currentTarget) setExportModalOpen(false);
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 18,
              width: "100%",
              maxWidth: 520,
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: "18px 24px",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "linear-gradient(to right, #f0fdf4, #ffffff)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 10,
                    background: "#dcfce7",
                    color: "#15803d",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 20,
                  }}
                >
                  <FaFileExcel />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "#0f172a" }}>
                    Export Laporan Excel (.xlsx)
                  </h3>
                  <p style={{ margin: 0, fontSize: 12, color: "#64748b", marginTop: 2 }}>
                    Pilih format dan jangkauan unit data yang ingin diunduh
                  </p>
                </div>
              </div>
              <button
                onClick={() => setExportModalOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "#94a3b8",
                  fontSize: 18,
                  padding: 6,
                }}
              >
                <FaTimes />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: "24px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {/* Opsi A: Multi-sheet Semua Unit */}
                <div
                  onClick={() => !downloading && handleDownloadExcel("all")}
                  style={{
                    padding: "16px 18px",
                    borderRadius: 12,
                    border: "2px solid #22c55e",
                    background: "#f0fdf4",
                    cursor: downloading ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 14,
                    transition: "transform 0.15s",
                  }}
                >
                  <div style={{ fontSize: 24, marginTop: 2 }}>📑</div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: "#14532d" }}>
                      Download Semua Unit (Multi-Sheet Workbook)
                    </div>
                    <div style={{ fontSize: 12, color: "#166534", marginTop: 4 }}>
                      1 File Excel berisi <strong>Sheet 1: Master Summary</strong> + Sheet terpisah untuk masing-masing {availableUnits.length} Fakultas/Unit.
                    </div>
                    <div style={{ fontSize: 11, color: "#15803d", marginTop: 6, fontWeight: 600 }}>
                      ⚡ Disarankan untuk evaluasi menyeluruh pimpinan & superadmin.
                    </div>
                  </div>
                </div>

                {/* Opsi B: Unit Terpilih Saja jika difilter */}
                {unitFilter !== "all" && (
                  <div
                    onClick={() => !downloading && handleDownloadExcel(unitFilter)}
                    style={{
                      padding: "16px 18px",
                      borderRadius: 12,
                      border: "1px solid #cbd5e1",
                      background: "#ffffff",
                      cursor: downloading ? "not-allowed" : "pointer",
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 14,
                    }}
                  >
                    <div style={{ fontSize: 24, marginTop: 2 }}>🏛️</div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a" }}>
                        Download Unit Ini Saja ({unitFilter})
                      </div>
                      <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                        Hanya mengunduh data stok real khusus unit {unitFilter}.
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {downloading && (
                <div style={{ textAlign: "center", marginTop: 16, color: "#15803d", fontWeight: 600, fontSize: 13 }}>
                  ⏳ Sedang merender workbook Excel multi-sheet, mohon tunggu...
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              style={{
                padding: "14px 24px",
                borderTop: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "flex-end",
                background: "#f8fafc",
              }}
            >
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                disabled={downloading}
                style={{
                  padding: "8px 18px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#334155",
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
