import React, { useEffect, useState, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import Swal from "sweetalert2";
import DesktopSidebarToggle from "../../components/DesktopSidebarToggle";
import SidebarLogo from "../../components/SidebarLogo";
import RoleSwitcher from "../../components/RoleSwitcher";
import useSupportUnread from "../../hooks/useSupportUnread";
import api from "../../api";
import "../../css/layout.css";
import "../../css/tabel.css";
import {
  FaBoxes,
  FaSearch,
  FaBuilding,
  FaCheckCircle,
  FaExclamationTriangle,
  FaTimesCircle,
  FaSyncAlt,
  FaHistory,
  FaTimes,
  FaFilter,
  FaFileExcel,
  FaLayerGroup,
  FaClipboardCheck,
  FaInbox
} from "react-icons/fa";

export default function DataBarangSuperAdmin() {
  const navigate = useNavigate();
  const location = useLocation();

  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;
  const normalizeRole = (r) => String(r || "").toLowerCase().replace(/[\s_]+/g, "");
  const activeRole = normalizeRole(currentUser?.role);
  const { supportUnreadCount } = useSupportUnread(activeRole);

  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);
  const [data, setData] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState("all");
  const [kategoriFilter, setKategoriFilter] = useState("all");
  const [kondisiFilter, setKondisiFilter] = useState("all");

  const [availableUnits, setAvailableUnits] = useState([]);
  const [availableCategories, setAvailableCategories] = useState([]);
  const [selectedDetailItem, setSelectedDetailItem] = useState(null);

  const sidebarMenus = useMemo(() => {
    return [
      { label: "Dashboard Super Admin", to: "/dashboardsuperadmin" },
      { label: "Monitoring Admin & User", to: "/superadmin/monitoring" },
      { label: "Data ATK User", to: "/superadmin/data-atk-user" },
      { label: "Master Data", to: "/superadmin/master-data" },
      { label: "Data Barang", to: "/superadmin/data-barang", active: true },
      { label: "Grafik Belanja", to: "/superadmin/grafik-belanja" },
      { label: "Approval Pengajuan", to: "/approval" },
      { label: "Klaim Barang User", to: "/klaim-barang" },
      { label: "Monitoring Stok Real", to: "/monitoring-stok-real" },
      { label: "Tambah & Kelola User", to: "/tambahuser" },
      { label: "Atur Periode", to: "/periode" },
      { label: "Daftar Barang ATK", to: "/superadmin/daftar-barang" },
      { label: "Stock Opname Barang", to: "/stock-opname" },
      { label: "Support", to: "/support" },
    ];
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (unitFilter !== "all") params.unit = unitFilter;
      if (kategoriFilter !== "all") params.kategori = kategoriFilter;
      if (kondisiFilter !== "all") params.kondisi_stok = kondisiFilter;

      const res = await api.get("/monitoring-stok-real", { params });
      if (res.data?.success) {
        setData(res.data.data || []);
        setSummary(res.data.summary || null);
        if (Array.isArray(res.data.available_units)) {
          setAvailableUnits(res.data.available_units);
        }
        if (Array.isArray(res.data.available_categories)) {
          setAvailableCategories(res.data.available_categories);
        }
      }
    } catch (err) {
      console.error("Gagal memuat Data Barang:", err);
      Swal.fire({
        icon: "error",
        title: "Gagal Memuat Data",
        text: err.response?.data?.message || "Terjadi kesalahan saat memuat katalog data barang.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [unitFilter, kategoriFilter, kondisiFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchData();
  };

  const getStatusBadge = (status, label) => {
    if (status === "kosong") {
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            backgroundColor: "#fee2e2",
            color: "#b91c1c",
            padding: "4px 10px",
            borderRadius: "20px",
            fontSize: "12px",
            fontWeight: 700,
          }}
        >
          <FaTimesCircle style={{ fontSize: "11px" }} /> {label || "Kosong"}
        </span>
      );
    }
    if (status === "kritis") {
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            backgroundColor: "#fef3c7",
            color: "#b45309",
            padding: "4px 10px",
            borderRadius: "20px",
            fontSize: "12px",
            fontWeight: 700,
          }}
        >
          <FaExclamationTriangle style={{ fontSize: "11px" }} /> {label || "Kritis"}
        </span>
      );
    }
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          backgroundColor: "#dcfce7",
          color: "#15803d",
          padding: "4px 10px",
          borderRadius: "20px",
          fontSize: "12px",
          fontWeight: 700,
        }}
      >
        <FaCheckCircle style={{ fontSize: "11px" }} /> {label || "Aman"}
      </span>
    );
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
            const isActive = location.pathname === m.to || (m.to === "/superadmin/data-barang" && location.pathname === "/superadmin/grafik-barang");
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
              <div className="topbar-title">Data Barang Terpadu</div>
              <div className="topbar-sub">
                Katalog data konsolidasi verifikasi stok opname dan seluruh klaim ATK unit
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
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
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
                  width: "48px",
                  height: "48px",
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
                <div style={{ fontSize: "12.5px", color: "#64748b", fontWeight: 600 }}>Total Entri Terdata</div>
                <div style={{ fontSize: "22px", fontWeight: 800, color: "#0f172a" }}>
                  {loading ? "..." : (summary?.total_items_terdata ?? data.length)}{" "}
                  <span style={{ fontSize: "12px", fontWeight: 500, color: "#64748b" }}>Barang</span>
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
                  width: "48px",
                  height: "48px",
                  borderRadius: "10px",
                  backgroundColor: "#2563eb",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "22px",
                }}
              >
                <FaClipboardCheck />
              </div>
              <div>
                <div style={{ fontSize: "12.5px", color: "#64748b", fontWeight: 600 }}>Total Stok Opname</div>
                <div style={{ fontSize: "22px", fontWeight: 800, color: "#0f172a" }}>
                  {loading ? "..." : data.reduce((s, i) => s + (Number(i.stok_opname_awal) || 0), 0)}{" "}
                  <span style={{ fontSize: "12px", fontWeight: 500, color: "#64748b" }}>Fisik Unit</span>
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
                  width: "48px",
                  height: "48px",
                  borderRadius: "10px",
                  backgroundColor: "#9333ea",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "22px",
                }}
              >
                <FaInbox />
              </div>
              <div>
                <div style={{ fontSize: "12.5px", color: "#64748b", fontWeight: 600 }}>Total Diterima (Klaim)</div>
                <div style={{ fontSize: "22px", fontWeight: 800, color: "#0f172a" }}>
                  {loading ? "..." : (summary?.total_stok_klaim_kumulatif ?? data.reduce((s, i) => s + (Number(i.stok_masuk_klaim) || 0), 0))}{" "}
                  <span style={{ fontSize: "12px", fontWeight: 500, color: "#64748b" }}>Unit</span>
                </div>
              </div>
            </div>

            <div
              style={{
                background: "linear-gradient(135deg, #ffffff 0%, #ecfdf5 100%)",
                borderRadius: "12px",
                padding: "20px",
                border: "1px solid #a7f3d0",
                boxShadow: "0 2px 4px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: "16px",
              }}
            >
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "10px",
                  backgroundColor: "#059669",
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
                <div style={{ fontSize: "12.5px", color: "#64748b", fontWeight: 600 }}>Total Real Fisik</div>
                <div style={{ fontSize: "22px", fontWeight: 800, color: "#047857" }}>
                  {loading ? "..." : (summary?.total_stok_real_kumulatif ?? data.reduce((s, i) => s + (Number(i.total_stok_real) || 0), 0))}{" "}
                  <span style={{ fontSize: "12px", fontWeight: 500, color: "#64748b" }}>Stok Riil</span>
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
                  Katalog Data Barang & Stok Konsolidasian
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                  Menghubungkan hasil verifikasi fisik Stock Opname dan barang riil yang diklaim unit.
                </p>
              </div>

              {/* ACTION BUTTONS */}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => navigate("/monitoring-stok-real")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    backgroundColor: "#005826",
                    color: "#ffffff",
                    border: "none",
                    padding: "9px 14px",
                    borderRadius: "8px",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  <FaFileExcel /> Buka Monitoring Detail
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
              {/* FILTER UNIT / FAKULTAS */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>Unit / Fakultas:</span>
                <select
                  value={unitFilter}
                  onChange={(e) => setUnitFilter(e.target.value)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    backgroundColor: "#fff",
                    fontWeight: 600,
                    color: "#0f172a",
                    minWidth: "180px",
                  }}
                >
                  <option value="all">&mdash; Semua Unit / Bagian &mdash;</option>
                  {availableUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              {/* FILTER KATEGORI / SATUAN */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>Satuan:</span>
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
                  <option value="all">Semua Satuan</option>
                  {availableCategories.map((kat) => (
                    <option key={kat} value={kat}>
                      {kat}
                    </option>
                  ))}
                </select>
              </div>

              {/* FILTER KONDISI STOK */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>Status:</span>
                <select
                  value={kondisiFilter}
                  onChange={(e) => setKondisiFilter(e.target.value)}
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
                  <option value="all">Semua Status</option>
                  <option value="aman">Stok Aman (&gt; 5)</option>
                  <option value="kritis">Stok Kritis (&le; 5)</option>
                  <option value="kosong">Stok Kosong (0)</option>
                </select>
              </div>

              {/* SEARCH */}
              <form
                onSubmit={handleSearchSubmit}
                style={{ display: "flex", alignItems: "center", flex: "1 1 220px", position: "relative" }}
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

              {(search.trim() || unitFilter !== "all" || kategoriFilter !== "all" || kondisiFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setUnitFilter("all");
                    setKategoriFilter("all");
                    setKondisiFilter("all");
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
                    <th style={{ width: "160px" }}>Unit / Bagian</th>
                    <th style={{ width: "120px" }}>Kode Barang</th>
                    <th>Nama Barang</th>
                    <th style={{ width: "80px", textAlign: "center" }}>Satuan</th>
                    <th style={{ width: "170px", textAlign: "center" }}>Stok Opname Terverifikasi</th>
                    <th style={{ width: "160px", textAlign: "center" }}>Total Diterima (Klaim)</th>
                    <th style={{ width: "150px", textAlign: "center" }}>Total Real Fisik</th>
                    <th style={{ width: "140px", textAlign: "center" }}>Status / Kondisi</th>
                    <th style={{ width: "80px", textAlign: "center" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="10" style={{ textAlign: "center", padding: "40px 16px", color: "#64748b" }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                          <FaSyncAlt className="spin" style={{ fontSize: "24px", color: "#005826" }} />
                          <span>Mengonsolidasi Data Barang...</span>
                        </div>
                      </td>
                    </tr>
                  ) : data.length === 0 ? (
                    <tr>
                      <td colSpan="10" style={{ textAlign: "center", padding: "50px 16px", color: "#64748b" }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                          <FaBoxes style={{ fontSize: "40px", color: "#cbd5e1" }} />
                          <strong style={{ fontSize: "15px", color: "#334155" }}>Tidak Ditemukan Data Barang</strong>
                          <span style={{ fontSize: "13px", maxWidth: "420px", color: "#64748b" }}>
                            Coba sesuaikan pilihan filter unit, kategori, atau kata kunci pencarian Anda.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    data.map((item, idx) => (
                      <tr key={`${item.unit}_${item.barang_id}_${idx}`} style={{ transition: "background-color 0.15s" }}>
                        <td style={{ textAlign: "center", color: "#64748b", fontWeight: 600 }}>{idx + 1}</td>
                        <td>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              backgroundColor: "#f8fafc",
                              border: "1px solid #e2e8f0",
                              padding: "4px 8px",
                              borderRadius: "6px",
                              fontSize: "12px",
                              fontWeight: 700,
                              color: "#334155",
                            }}
                          >
                            <FaBuilding style={{ fontSize: "10px", color: "#64748b" }} />
                            {item.unit}
                          </span>
                        </td>
                        <td style={{ fontWeight: 700, color: "#005826", fontFamily: "monospace" }}>
                          {item.kode_barang}
                        </td>
                        <td style={{ fontWeight: 600, color: "#0f172a" }}>
                          <span>{item.nama_barang}</span>
                        </td>
                        <td style={{ textAlign: "center", color: "#475569" }}>{item.satuan}</td>

                        {/* STOK OPNAME TERVERIFIKASI */}
                        <td style={{ textAlign: "center" }}>
                          <span
                            style={{
                              display: "inline-block",
                              fontWeight: 700,
                              color: item.stok_opname_awal > 0 ? "#1e40af" : "#94a3b8",
                              backgroundColor: item.stok_opname_awal > 0 ? "#eff6ff" : "#f8fafc",
                              padding: "3px 10px",
                              borderRadius: "6px",
                              fontSize: "13.5px",
                            }}
                          >
                            {item.stok_opname_awal}
                          </span>
                        </td>

                        {/* TOTAL DITERIMA (KLAIM) */}
                        <td style={{ textAlign: "center" }}>
                          <span
                            style={{
                              display: "inline-block",
                              fontWeight: 700,
                              color: item.stok_masuk_klaim > 0 ? "#7e22ce" : "#94a3b8",
                              backgroundColor: item.stok_masuk_klaim > 0 ? "#faf5ff" : "#f8fafc",
                              padding: "3px 10px",
                              borderRadius: "6px",
                              fontSize: "13.5px",
                            }}
                          >
                            {item.stok_masuk_klaim > 0 ? `+${item.stok_masuk_klaim}` : 0}
                          </span>
                        </td>

                        {/* TOTAL REAL FISIK */}
                        <td style={{ textAlign: "center" }}>
                          <span
                            style={{
                              display: "inline-block",
                              fontWeight: 800,
                              color: item.total_stok_real === 0 ? "#b91c1c" : "#15803d",
                              backgroundColor: item.total_stok_real === 0 ? "#fee2e2" : "#dcfce7",
                              padding: "4px 12px",
                              borderRadius: "20px",
                              fontSize: "14px",
                            }}
                          >
                            {item.total_stok_real}
                          </span>
                        </td>

                        {/* STATUS / KONDISI */}
                        <td style={{ textAlign: "center" }}>
                          {getStatusBadge(item.status_stok, item.status_label)}
                        </td>

                        {/* AKSI */}
                        <td style={{ textAlign: "center" }}>
                          {item.claim_count > 0 ? (
                            <button
                              type="button"
                              onClick={() => setSelectedDetailItem(item)}
                              title="Lihat Riwayat Klaim"
                              style={{
                                border: "1px solid #cbd5e1",
                                background: "#fff",
                                color: "#005826",
                                padding: "4px 8px",
                                borderRadius: "6px",
                                cursor: "pointer",
                                fontSize: "11.5px",
                                fontWeight: 600,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              <FaHistory /> Detail
                            </button>
                          ) : (
                            <span style={{ fontSize: "12px", color: "#94a3b8" }}>&mdash;</span>
                          )}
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
                  Menampilkan <strong>{data.length}</strong> entri barang terpadu
                </div>
                <div style={{ display: "flex", gap: "16px" }}>
                  <span>
                    Stok Opname: <strong>{data.reduce((s, i) => s + (Number(i.stok_opname_awal) || 0), 0)}</strong>
                  </span>
                  <span>
                    Total Klaim: <strong style={{ color: "#7e22ce" }}>{data.reduce((s, i) => s + (Number(i.stok_masuk_klaim) || 0), 0)}</strong>
                  </span>
                  <span>
                    Total Real Fisik: <strong style={{ color: "#15803d", fontSize: "14px" }}>{data.reduce((s, i) => s + (Number(i.total_stok_real) || 0), 0)}</strong>
                  </span>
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
            style={{ maxWidth: "680px", width: "100%" }}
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
                  Rincian Klaim: {selectedDetailItem.nama_barang}
                </h3>
                <span style={{ fontSize: "12.5px", color: "#64748b" }}>
                  Unit: <strong>{selectedDetailItem.unit}</strong> &bull; Total Klaim: {selectedDetailItem.stok_masuk_klaim} {selectedDetailItem.satuan}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailItem(null)}
                aria-label="Tutup rincian modal"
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
                      <th style={{ background: "#005826", color: "#fff", padding: "10px" }}>Pemohon</th>
                      <th style={{ background: "#005826", color: "#fff", padding: "10px", textAlign: "center" }}>Jumlah</th>
                      <th style={{ background: "#005826", color: "#fff", padding: "10px" }}>Tanggal Klaim</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedDetailItem.claim_history && selectedDetailItem.claim_history.length > 0 ? (
                      selectedDetailItem.claim_history.map((rk, i) => (
                        <tr key={i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ textAlign: "center", padding: "10px" }}>{i + 1}</td>
                          <td style={{ padding: "10px", fontWeight: 600 }}>#{rk.pengajuan_id}</td>
                          <td style={{ padding: "10px" }}>{rk.tahun_akademik}</td>
                          <td style={{ padding: "10px" }}>{rk.pemohon}</td>
                          <td style={{ padding: "10px", textAlign: "center", fontWeight: 700, color: "#16a34a" }}>
                            {rk.qty_klaim} {selectedDetailItem.satuan}
                          </td>
                          <td style={{ padding: "10px", fontSize: "11.5px" }}>{rk.claimed_at}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="6" style={{ textAlign: "center", padding: "20px", color: "#64748b" }}>
                          Tidak ada riwayat klaim terperinci.
                        </td>
                      </tr>
                    )}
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

