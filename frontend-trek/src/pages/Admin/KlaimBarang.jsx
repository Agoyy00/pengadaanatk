import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import Swal from "sweetalert2";
import DesktopSidebarToggle from "../../components/DesktopSidebarToggle";
import SidebarLogo from "../../components/SidebarLogo";
import RoleSwitcher from "../../components/RoleSwitcher";
import PeriodeTimer from "../../components/PeriodeTimer";
import useSupportUnread from "../../hooks/useSupportUnread";
import "../../css/layout.css";
import "../../css/Barang.css";
import {
  FaBoxes,
  FaCheckCircle,
  FaUserCheck,
  FaSearch
} from "react-icons/fa";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

const normalizeRole = (role) =>
  String(role || "")
    .toLowerCase()
    .replace(/[\s_]+/g, "");

export default function KlaimBarang() {
  const navigate = useNavigate();
  const location = useLocation();

  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;
  const role = normalizeRole(currentUser?.role);
  const token = localStorage.getItem("token");

  const { supportUnreadCount } = useSupportUnread(role);

  // States
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingItemId, setProcessingItemId] = useState(null);
  const [expandedIds, setExpandedIds] = useState(new Set()); // IDs of pengajuan whose items table is opened

  // Filters
  const [search, setSearch] = useState("");
  const [userFilter, setUserFilter] = useState("all");
  const [unitFilter, setUnitFilter] = useState("all");
  const [statusTab, setStatusTab] = useState("active"); // "active" (siap klaim) | "all" | "selesai"
  const [viewMode, setViewMode] = useState("grouped"); // "grouped" | "table"

  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);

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
        { label: "Klaim Barang User", to: "/klaim-barang", active: true },
        { label: "Monitoring Stok Real", to: "/monitoring-stok-real" },
        { label: "Tambah & Kelola User", to: "/tambahuser" },
        { label: "Atur Periode", to: "/periode" },
        { label: "Daftar Barang ATK", to: "/superadmin/daftar-barang" },
        { label: "Stock Opname Barang", to: "/stock-opname" },
        { label: "Support", to: "/support" },
      ];
    }
    // Admin
    return [
      { label: "Dashboard Admin", to: "/dashboardadmin" },
      { label: "Verifikasi Pengajuan", to: "/verifikasi" },
      { label: "Klaim Barang User", to: "/klaim-barang", active: true },
      { label: "Monitoring Stok Real", to: "/monitoring-stok-real" },
      { label: "Kelola Barang ATK", to: "/kelola-barang" },
      { label: "Grafik Usulan Barang", to: "/grafik-usulan-barang" },
      { label: "Stock Opname Barang", to: "/stock-opname" },
      { label: "Support", to: "/support" },
    ];
  }, [role]);

  // Load Data
  const loadKlaimData = async (targetStatus = statusTab) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/klaim-barang?status=${targetStatus}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setData(json.data);
      } else {
        setData([]);
      }
    } catch (err) {
      console.error("Gagal memuat data klaim barang:", err);
      Swal.fire("Error", "Gagal memuat daftar pengajuan siap klaim.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadKlaimData(statusTab);
  }, [statusTab]);

  // Toggle Collapse / Expand
  const toggleExpand = (pengajuanId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(pengajuanId)) {
        next.delete(pengajuanId);
      } else {
        next.add(pengajuanId);
      }
      return next;
    });
  };

  // Expand / Collapse All
  const handleExpandAll = () => {
    if (expandedIds.size === filteredData.length) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(filteredData.map((p) => p.id)));
    }
  };

  // Filtered List
  const filteredData = useMemo(() => {
    return data.filter((p) => {
      // Filter per user
      if (userFilter !== "all" && String(p.user_id) !== String(userFilter)) {
        return false;
      }
      // Filter per unit
      if (unitFilter !== "all" && p.unit !== unitFilter) {
        return false;
      }
      // Search
      if (search.trim()) {
        const q = search.toLowerCase();
        const pemohon = (p.nama_pemohon || "").toLowerCase();
        const unit = (p.unit || "").toLowerCase();
        const tahun = (p.tahun_akademik || "").toLowerCase();
        const hasItem = (p.items_detail || p.items || []).some(
          (i) =>
            (i.barang?.nama || "").toLowerCase().includes(q) ||
            (i.barang?.kode || "").toLowerCase().includes(q)
        );
        return pemohon.includes(q) || unit.includes(q) || tahun.includes(q) || hasItem;
      }
      return true;
    });
  }, [data, userFilter, unitFilter, search]);

  // Unique Users for Dropdown
  const userOptions = useMemo(() => {
    const map = new Map();
    data.forEach((p) => {
      if (p.user_id && !map.has(p.user_id)) {
        map.set(p.user_id, {
          id: p.user_id,
          name: p.user?.name || p.nama_pemohon,
          email: p.user?.email || "",
          unit: p.unit,
        });
      }
    });
    return Array.from(map.values());
  }, [data]);

  // Unique Units for Dropdown
  const unitOptions = useMemo(() => {
    const set = new Set();
    data.forEach((p) => {
      if (p.unit) set.add(p.unit);
    });
    return Array.from(set).sort();
  }, [data]);

  // Grouped by User
  const groupedByUser = useMemo(() => {
    const groups = {};
    filteredData.forEach((p) => {
      const uId = p.user_id || `user_${p.nama_pemohon}`;
      if (!groups[uId]) {
        groups[uId] = {
          user_id: p.user_id,
          userName: p.user?.name || p.nama_pemohon,
          userEmail: p.user?.email || "-",
          unit: p.unit || "-",
          jabatan: p.jabatan || "-",
          pengajuans: [],
        };
      }
      groups[uId].pengajuans.push(p);
    });
    return Object.values(groups);
  }, [filteredData]);

  // Total Metrics
  const metrics = useMemo(() => {
    const totalPengajuan = filteredData.length;
    const totalUser = new Set(filteredData.map((p) => p.user_id)).size;
    const totalItemsQty = filteredData.reduce((acc, p) => {
      const items = p.items_detail || p.items || [];
      return (
        acc +
        items.reduce((iAcc, item) => {
          return (
            iAcc +
            (item.qty_klaim !== undefined
              ? item.qty_klaim
              : item.jumlah_disetujui ?? item.jumlah_diajukan)
          );
        }, 0)
      );
    }, 0);
    return { totalPengajuan, totalUser, totalItemsQty };
  }, [filteredData]);

  /**
   * Handle Individual Item Claim (Partial Claim - Task 2.2)
   */
  const handleKlaimItem = async (pengajuan, item) => {
    const namaBarang = item.barang?.nama || `Barang #${item.barang_id}`;
    const kodeBarang = item.barang?.kode || "-";
    const satuan = item.barang?.satuan || "Pcs";
    const sisaAwal = item.sisa_stok_sekarang ?? item.sisa_stok ?? 0;
    const qtyKlaim = item.qty_klaim ?? item.jumlah_disetujui ?? item.jumlah_diajukan;
    const sisaAkhir = sisaAwal + qtyKlaim;

    const confirmModal = await Swal.fire({
      title: "Konfirmasi Klaim Item",
      html: `
        <div style="text-align: left; font-size: 13.5px; color: #334155; line-height: 1.5;">
          <p style="margin-bottom: 12px;">
            Anda akan memproses klaim per-item untuk barang berikut:
          </p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; margin-bottom: 14px;">
            <div style="font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 4px;">${namaBarang}</div>
            <div style="font-size: 12px; color: #64748b; margin-bottom: 8px;">
              Kode: ${kodeBarang} &bull; Pengajuan #${pengajuan.id} (${pengajuan.nama_pemohon} - ${pengajuan.unit})
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; text-align: center; margin-top: 10px;">
              <div style="background: #ffffff; padding: 8px; border-radius: 6px; border: 1px solid #e2e8f0;">
                <div style="font-size: 11px; color: #64748b;">Sisa Stok Awal</div>
                <div style="font-size: 15px; font-weight: 700; color: #334155;">${sisaAwal} ${satuan}</div>
              </div>
              <div style="background: #f0fdf4; padding: 8px; border-radius: 6px; border: 1px solid #bbf7d0;">
                <div style="font-size: 11px; color: #166534;">Jumlah Klaim (+)</div>
                <div style="font-size: 15px; font-weight: 800; color: #15803d;">+${qtyKlaim} ${satuan}</div>
              </div>
              <div style="background: #eff6ff; padding: 8px; border-radius: 6px; border: 1px solid #bfdbfe;">
                <div style="font-size: 11px; color: #1e40af;">Sisa Stok Akhir</div>
                <div style="font-size: 15px; font-weight: 800; color: #0284c7;">${sisaAkhir} ${satuan}</div>
              </div>
            </div>
          </div>
          <div style="font-size: 12px; color: #64748b; background: #eff6ff; padding: 8px 12px; border-radius: 6px; border: 1px solid #bfdbfe;">
            💡 <em>Stok Opname barang ini milik user akan langsung bertambah di database, sementara item lain dalam pengajuan ini tetap dalam status menunggu hingga diklaim.</em>
          </div>
        </div>
      `,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Ya, Klaim Item Ini",
      cancelButtonText: "Batal",
      confirmButtonColor: "#005826",
      cancelButtonColor: "#64748b",
      width: "550px",
    });

    if (!confirmModal.isConfirmed) return;

    setProcessingItemId(item.id);
    try {
      const res = await fetch(`${API_BASE}/klaim-barang/${pengajuan.id}/item/${item.id}/klaim`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal memproses klaim item.");
      }

      if (json.is_all_claimed) {
        Swal.fire({
          icon: "success",
          title: "Semua Item Terklaim!",
          html: `
            <p>Barang <strong>${namaBarang}</strong> berhasil diklaim.</p>
            <p style="color: #15803d; font-weight: 700; margin-top: 6px;">
              Seluruh item dalam Pengajuan #${pengajuan.id} kini telah selesai diklaim! Status pengajuan telah diperbarui menjadi <strong>Selesai</strong>.
            </p>
          `,
          confirmButtonColor: "#005826",
        });
      } else {
        Swal.fire({
          toast: true,
          position: "top-end",
          icon: "success",
          title: `Barang "${namaBarang}" (+${qtyKlaim} ${satuan}) berhasil diklaim!`,
          showConfirmButton: false,
          timer: 2500,
        });
      }

      // Reload data to reflect new stocks and status
      loadKlaimData();
    } catch (err) {
      console.error("Error klaim item:", err);
      Swal.fire("Gagal Klaim", err.message || "Terjadi kesalahan pada sistem.", "error");
    } finally {
      setProcessingItemId(null);
    }
  };

  /**
   * Helper to render Pengajuan Status Indicator
   */
  const renderPengajuanBadge = (p) => {
    const isSelesai = p.is_all_claimed || String(p.status).toLowerCase() === "selesai";
    const claimedCount = p.claimed_items_count || 0;
    const totalCount = p.total_items_count || (p.items_detail || p.items || []).length;

    if (isSelesai) {
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: "4px 10px",
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 700,
            background: "#dcfce7",
            color: "#166534",
            border: "1px solid #bbf7d0",
          }}
        >
          Selesai ({totalCount}/{totalCount} Item Terklaim)
        </span>
      );
    }

    if (claimedCount > 0) {
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: "4px 10px",
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 700,
            background: "#eff6ff",
            color: "#1d4ed8",
            border: "1px solid #bfdbfe",
          }}
        >
          Sebagian Terklaim ({claimedCount}/{totalCount} Item)
        </span>
      );
    }

    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          padding: "4px 10px",
          borderRadius: 6,
          fontSize: 12,
          fontWeight: 700,
          background: "#fef3c7",
          color: "#92400e",
          border: "1px solid #fde68a",
        }}
      >
        Belum Diklaim (0/{totalCount} Item)
      </span>
    );
  };

  return (
    <div className="layout">
      <DesktopSidebarToggle isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />
      {isSidebarOpen && (
        <div className="sidebar-overlay open" onClick={() => setIsSidebarOpen(false)} />
      )}

      {/* SIDEBAR */}
      <aside className={`sidebar ${isSidebarOpen ? "open" : ""}`}>
        <SidebarLogo onClose={() => setIsSidebarOpen(false)} />
        <nav className="sidebar-menu">
          {sidebarMenus.map((m) => {
            const isActive = location.pathname === m.to || m.active;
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

      {/* MAIN CONTENT */}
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
              <div className="topbar-title">Klaim Barang User</div>
              <div className="topbar-sub">
                Pengecekan dan klaim item per item pengajuan yang telah disetujui Superadmin
              </div>
            </div>
          </div>
          <div className="topbar-right">
            <img src="/LogoYarsiFull.jpeg" alt="Logo Universitas YARSI" className="topbar-logo-full" />
            <PeriodeTimer typeFilter="pengajuan" />
            <PeriodeTimer typeFilter="stock_opname" />
            <span>Role: </span>
            <RoleSwitcher />
          </div>
        </header>

        <section className="main-content">
          {/* STATS HEADER CARDS */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 16,
              marginBottom: 20,
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: 14,
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: "#f0fdf4",
                  color: "#16a34a",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 22,
                }}
              >
                <FaBoxes />
              </div>
              <div>
                <div style={{ fontSize: 13, color: "#64748b", fontWeight: 600 }}>
                  Pengajuan Siap Klaim
                </div>
                <div style={{ fontSize: 24, fontWeight: 800, color: "#0f172a" }}>
                  {metrics.totalPengajuan}
                </div>
              </div>
            </div>

            <div
              style={{
                background: "#ffffff",
                borderRadius: 14,
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: "#eff6ff",
                  color: "#2563eb",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 22,
                }}
              >
                <FaUserCheck />
              </div>
              <div>
                <div style={{ fontSize: 13, color: "#64748b", fontWeight: 600 }}>
                  User Pemohon
                </div>
                <div style={{ fontSize: 24, fontWeight: 800, color: "#0f172a" }}>
                  {metrics.totalUser}
                </div>
              </div>
            </div>

            <div
              style={{
                background: "#ffffff",
                borderRadius: 14,
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
                display: "flex",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: "#fef3c7",
                  color: "#d97706",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 22,
                }}
              >
                <FaCheckCircle />
              </div>
              <div>
                <div style={{ fontSize: 13, color: "#64748b", fontWeight: 600 }}>
                  Total Unit Barang
                </div>
                <div style={{ fontSize: 24, fontWeight: 800, color: "#0f172a" }}>
                  {metrics.totalItemsQty.toLocaleString("id-ID")}
                </div>
              </div>
            </div>
          </div>

          {/* FILTER & TOOLBAR CARD */}
          <div
            className="card"
            style={{
              padding: "16px 20px",
              marginBottom: 20,
              display: "flex",
              flexWrap: "wrap",
              gap: 12,
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            {/* Search Input */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: "8px 14px",
                flex: "1 1 240px",
                minWidth: 220,
              }}
            >
              <FaSearch style={{ color: "#94a3b8" }} />
              <input
                type="text"
                placeholder="Cari pemohon, unit, atau barang..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  border: "none",
                  background: "transparent",
                  outline: "none",
                  width: "100%",
                  fontSize: 13.5,
                }}
              />
            </div>

            {/* Filter Group: User, Unit, & Status */}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              {/* Status Tab / Filter */}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "#475569" }}>
                  Status:
                </span>
                <select
                  value={statusTab}
                  onChange={(e) => setStatusTab(e.target.value)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: 10,
                    border: "1px solid #cbd5e1",
                    fontSize: 13,
                    background: "#ffffff",
                    cursor: "pointer",
                    fontWeight: 600,
                  }}
                >
                  <option value="active">Siap Klaim (Belum Selesai)</option>
                  <option value="all">Semua Status</option>
                  <option value="selesai">Sudah Selesai</option>
                </select>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "#475569" }}>
                  User:
                </span>
                <select
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: 10,
                    border: "1px solid #cbd5e1",
                    fontSize: 13,
                    background: "#ffffff",
                    cursor: "pointer",
                  }}
                >
                  <option value="all">Semua User ({userOptions.length})</option>
                  {userOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "#475569" }}>
                  Unit:
                </span>
                <select
                  value={unitFilter}
                  onChange={(e) => setUnitFilter(e.target.value)}
                  style={{
                    padding: "8px 12px",
                    borderRadius: 10,
                    border: "1px solid #cbd5e1",
                    fontSize: 13,
                    background: "#ffffff",
                    cursor: "pointer",
                  }}
                >
                  <option value="all">Semua Unit</option>
                  {unitOptions.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>

              {/* View Mode Toggle: Grouped vs Table */}
              <div
                style={{
                  display: "inline-flex",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  overflow: "hidden",
                  background: "#f1f5f9",
                  padding: 2,
                }}
              >
                <button
                  type="button"
                  onClick={() => setViewMode("grouped")}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 12px",
                    fontSize: 12.5,
                    fontWeight: 600,
                    border: "none",
                    borderRadius: 8,
                    cursor: "pointer",
                    background: viewMode === "grouped" ? "#ffffff" : "transparent",
                    color: viewMode === "grouped" ? "#005826" : "#64748b",
                    boxShadow: viewMode === "grouped" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                    transition: "all 0.15s ease",
                  }}
                  title="Tampilan Dikelompokkan Per User"
                >
                  Group User
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 12px",
                    fontSize: 12.5,
                    fontWeight: 600,
                    border: "none",
                    borderRadius: 8,
                    cursor: "pointer",
                    background: viewMode === "table" ? "#ffffff" : "transparent",
                    color: viewMode === "table" ? "#005826" : "#64748b",
                    boxShadow: viewMode === "table" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                    transition: "all 0.15s ease",
                  }}
                  title="Tampilan Tabel Standar"
                >
                  Tabel Standar
                </button>
              </div>

              {/* Expand/Collapse All Button */}
              {filteredData.length > 0 && (
                <button
                  type="button"
                  onClick={handleExpandAll}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 12px",
                    borderRadius: 10,
                    border: "1px solid #cbd5e1",
                    background: "#f8fafc",
                    color: "#475569",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  title={expandedIds.size === filteredData.length ? "Tutup Semua Detail" : "Buka Semua Detail"}
                >
                  {expandedIds.size === filteredData.length ? "Tutup Semua" : "Buka Semua"}
                </button>
              )}

              {/* Refresh Button */}
              <button
                type="button"
                onClick={() => loadKlaimData(statusTab)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 14px",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#334155",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                title="Muat Ulang Data"
              >
                {loading ? "Memuat..." : "Refresh"}
              </button>
            </div>
          </div>

          {/* CONTENT SECTION */}
          {loading ? (
            <div className="card" style={{ textAlign: "center", padding: "60px 20px" }}>
              <div className="ldap-spinner" style={{ margin: "0 auto 16px auto", width: 36, height: 36 }} />
              <div style={{ color: "#64748b", fontWeight: 600 }}>
                Memuat daftar pengajuan siap klaim...
              </div>
            </div>
          ) : filteredData.length === 0 ? (
            <div className="card" style={{ textAlign: "center", padding: "70px 20px" }}>
              <div style={{ fontSize: 50, marginBottom: 12 }}>📦</div>
              <h3 style={{ fontSize: 18, fontWeight: 700, color: "#1e293b", marginBottom: 6 }}>
                Tidak Ada Pengajuan
              </h3>
              <p style={{ fontSize: 13.5, color: "#64748b", maxWidth: 480, margin: "0 auto" }}>
                {statusTab === "active"
                  ? "Saat ini tidak ada pengajuan user yang menunggu klaim barang."
                  : "Tidak ditemukan data pengajuan dengan filter yang dipilih."}
              </p>
            </div>
          ) : viewMode === "grouped" ? (
            /* ================= VIEW MODE 1: GROUPED PER USER ================= */
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {groupedByUser.map((group) => (
                <div
                  key={group.user_id}
                  className="card"
                  style={{
                    padding: 0,
                    overflow: "hidden",
                    border: "1px solid #e2e8f0",
                    borderRadius: 14,
                  }}
                >
                  {/* Group Header */}
                  <div
                    style={{
                      background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
                      padding: "16px 22px",
                      borderBottom: "1px solid #e2e8f0",
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          background: "#005826",
                          color: "#ffffff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 800,
                          fontSize: 16,
                          boxShadow: "0 2px 8px rgba(0,88,38,0.25)",
                        }}
                      >
                        {group.userName?.charAt(0)?.toUpperCase() || "U"}
                      </div>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                            {group.userName}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              background: "#e0f2fe",
                              color: "#0369a1",
                              padding: "2px 8px",
                              borderRadius: 12,
                            }}
                          >
                            {group.jabatan}
                          </span>
                        </div>
                        <div style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>
                          {group.unit} &bull; {group.userEmail}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span
                        style={{
                          background: "#dcfce7",
                          color: "#166534",
                          padding: "6px 14px",
                          borderRadius: 20,
                          fontSize: 12.5,
                          fontWeight: 700,
                          border: "1px solid #bbf7d0",
                        }}
                      >
                        {group.pengajuans.length} Pengajuan
                      </span>
                    </div>
                  </div>

                  {/* Pengajuan items inside this group */}
                  <div style={{ padding: "18px 22px" }}>
                    {group.pengajuans.map((p) => {
                      const items = p.items_detail || p.items || [];
                      const isExpanded = expandedIds.has(p.id);
                      const totalQty = items.reduce(
                        (sum, i) => sum + (i.qty_klaim ?? i.jumlah_disetujui ?? i.jumlah_diajukan),
                        0
                      );

                      return (
                        <div
                          key={p.id}
                          style={{
                            border: "1px solid #e2e8f0",
                            borderRadius: 12,
                            marginBottom: 16,
                            overflow: "hidden",
                            background: "#ffffff",
                            boxShadow: isExpanded ? "0 4px 12px rgba(0,0,0,0.05)" : "none",
                            transition: "all 0.2s ease",
                          }}
                        >
                          {/* TASK 2.1: Pengajuan Summary Row (List Item tersembunyi di balik tombol Lihat Detail) */}
                          <div
                            style={{
                              padding: "14px 18px",
                              background: isExpanded ? "#f8fafc" : "#ffffff",
                              borderBottom: isExpanded ? "1px solid #e2e8f0" : "none",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 12,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                              <span style={{ fontWeight: 800, fontSize: 14.5, color: "#0f172a" }}>
                                Pengajuan #{p.id}
                              </span>
                              <span
                                style={{
                                  fontSize: 12,
                                  background: "#f1f5f9",
                                  padding: "3px 8px",
                                  borderRadius: 6,
                                  color: "#475569",
                                  display: "inline-flex",
                                  alignItems: "center",
                                }}
                              >
                                {p.tahun_akademik}
                              </span>
                              <span
                                style={{
                                  fontSize: 12,
                                  color: "#64748b",
                                  background: "#f8fafc",
                                  padding: "3px 8px",
                                  borderRadius: 6,
                                  border: "1px solid #e2e8f0",
                                }}
                              >
                                {items.length} Jenis Barang ({totalQty} Unit)
                              </span>
                              {/* Status Indikator Terklaim */}
                              {renderPengajuanBadge(p)}
                            </div>

                            {/* Tombol Lihat Detail (Task 2.1) */}
                            <button
                              type="button"
                              onClick={() => toggleExpand(p.id)}
                              style={{
                                background: isExpanded ? "#e2e8f0" : "#f1f5f9",
                                color: isExpanded ? "#0f172a" : "#005826",
                                border: "1px solid #cbd5e1",
                                borderRadius: 8,
                                padding: "7px 14px",
                                fontSize: 13,
                                fontWeight: 700,
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                transition: "all 0.15s ease",
                              }}
                            >
                              {isExpanded ? "Tutup Detail" : `Lihat Detail (${items.length} Item)`}
                            </button>
                          </div>

                          {/* TASK 2.1 & 2.2: Items Table - Terbuka saat 'Lihat Detail' diklik */}
                          {isExpanded && (
                            <div style={{ overflowX: "auto", background: "#ffffff" }}>
                              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                                <thead>
                                  <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#64748b" }}>
                                    <th style={{ padding: "10px 14px", width: 40, textAlign: "center" }}>No</th>
                                    <th style={{ padding: "10px 14px", textAlign: "left" }}>Nama Barang</th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", width: 80 }}>Satuan</th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", width: 100 }}>Kebutuhan</th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", width: 120 }}>Sisa Stok Saat Ini</th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", width: 130, background: "#f0fdf4", color: "#166534" }}>
                                      Jumlah Disetujui
                                    </th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", width: 130, background: "#eff6ff", color: "#1d4ed8" }}>
                                      Estimasi Stok Baru
                                    </th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", width: 140 }}>Status Item</th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", width: 130 }}>Aksi</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {items.map((item, idx) => {
                                    const nama = item.barang?.nama || `Barang #${item.barang_id}`;
                                    const kode = item.barang?.kode || "-";
                                    const satuan = item.barang?.satuan || "Pcs";
                                    const sisaAwal = item.sisa_stok_sekarang ?? item.sisa_stok ?? 0;
                                    const qtyKlaim = item.qty_klaim ?? item.jumlah_disetujui ?? item.jumlah_diajukan;
                                    const sisaAkhir = sisaAwal + qtyKlaim;
                                    const isClaimed = Boolean(item.is_claimed);
                                    const isItemProcessing = processingItemId === item.id;

                                    return (
                                      <tr
                                        key={item.id || idx}
                                        style={{
                                          borderBottom: "1px solid #f1f5f9",
                                          background: isClaimed ? "#fbfdfb" : "#ffffff",
                                        }}
                                      >
                                        <td style={{ padding: "10px 14px", textAlign: "center", color: "#94a3b8" }}>
                                          {idx + 1}
                                        </td>
                                        <td style={{ padding: "10px 14px" }}>
                                          <div style={{ fontWeight: 600, color: "#1e293b" }}>{nama}</div>
                                          <div style={{ fontSize: 11.5, color: "#94a3b8" }}>Kode: {kode}</div>
                                        </td>
                                        <td style={{ padding: "10px 14px", textAlign: "center", color: "#475569" }}>
                                          {satuan}
                                        </td>
                                        <td style={{ padding: "10px 14px", textAlign: "center", color: "#475569" }}>
                                          {item.kebutuhan_total}
                                        </td>
                                        <td style={{ padding: "10px 14px", textAlign: "center", fontWeight: 600, color: "#475569" }}>
                                          {sisaAwal}
                                        </td>
                                        <td
                                          style={{
                                            padding: "10px 14px",
                                            textAlign: "center",
                                            fontWeight: 800,
                                            color: "#15803d",
                                            background: isClaimed ? "#f0fdf4" : "#f0fdf4",
                                          }}
                                        >
                                          +{qtyKlaim}
                                        </td>
                                        <td
                                          style={{
                                            padding: "10px 14px",
                                            textAlign: "center",
                                            fontWeight: 800,
                                            color: "#0369a1",
                                            background: "#eff6ff",
                                          }}
                                        >
                                          {sisaAkhir}
                                        </td>
                                        <td style={{ padding: "10px 14px", textAlign: "center" }}>
                                          {isClaimed ? (
                                            <span
                                              style={{
                                                display: "inline-flex",
                                                alignItems: "center",
                                                padding: "3px 8px",
                                                borderRadius: 6,
                                                fontSize: 11.5,
                                                fontWeight: 700,
                                                background: "#dcfce7",
                                                color: "#166534",
                                                border: "1px solid #bbf7d0",
                                              }}
                                            >
                                              Terklaim
                                            </span>
                                          ) : (
                                            <span
                                              style={{
                                                display: "inline-flex",
                                                alignItems: "center",
                                                padding: "3px 8px",
                                                borderRadius: 6,
                                                fontSize: 11.5,
                                                fontWeight: 600,
                                                background: "#fef3c7",
                                                color: "#92400e",
                                                border: "1px solid #fde68a",
                                              }}
                                            >
                                              Menunggu
                                            </span>
                                          )}
                                        </td>
                                        {/* TASK 2.2: Tombol Klaim Individual Per Item */}
                                        <td style={{ padding: "10px 14px", textAlign: "center" }}>
                                          {isClaimed ? (
                                            <button
                                              type="button"
                                              disabled
                                              style={{
                                                background: "#f1f5f9",
                                                color: "#94a3b8",
                                                border: "1px solid #e2e8f0",
                                                borderRadius: 6,
                                                padding: "6px 12px",
                                                fontSize: 12,
                                                fontWeight: 600,
                                                cursor: "default",
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 4,
                                              }}
                                            >
                                              Selesai
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => handleKlaimItem(p, item)}
                                              disabled={isItemProcessing}
                                              style={{
                                                background: isItemProcessing
                                                  ? "#94a3b8"
                                                  : "linear-gradient(135deg, #005826, #16a34a)",
                                                color: "#ffffff",
                                                border: "none",
                                                borderRadius: 6,
                                                padding: "6px 14px",
                                                fontSize: 12.5,
                                                fontWeight: 700,
                                                cursor: isItemProcessing ? "not-allowed" : "pointer",
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 6,
                                                boxShadow: "0 2px 4px rgba(0, 88, 38, 0.2)",
                                              }}
                                              title={`Klaim ${nama} (${qtyKlaim} ${satuan})`}
                                            >
                                              {isItemProcessing ? "Memproses..." : "Klaim"}
                                            </button>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* ================= VIEW MODE 2: TABLE STANDAR DENGAN ACCORDION DETAIL ================= */
            <div className="card" style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569" }}>
                      <th style={{ padding: "12px 16px", textAlign: "left" }}>ID & Tahun</th>
                      <th style={{ padding: "12px 16px", textAlign: "left" }}>Pemohon / Unit</th>
                      <th style={{ padding: "12px 16px", textAlign: "center" }}>Ringkasan Barang</th>
                      <th style={{ padding: "12px 16px", textAlign: "center" }}>Progress Klaim</th>
                      <th style={{ padding: "12px 16px", textAlign: "center" }}>Aksi Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredData.map((p) => {
                      const items = p.items_detail || p.items || [];
                      const isExpanded = expandedIds.has(p.id);
                      const totalQty = items.reduce(
                        (sum, i) => sum + (i.qty_klaim ?? i.jumlah_disetujui ?? i.jumlah_diajukan),
                        0
                      );

                      return (
                        <React.Fragment key={p.id}>
                          <tr
                            style={{
                              borderBottom: isExpanded ? "none" : "1px solid #f1f5f9",
                              background: isExpanded ? "#f8fafc" : "#ffffff",
                              transition: "background 0.15s ease",
                            }}
                          >
                            <td style={{ padding: "14px 16px", verticalAlign: "middle" }}>
                              <div style={{ fontWeight: 800, color: "#0f172a" }}>#{p.id}</div>
                              <div style={{ fontSize: 12, color: "#64748b" }}>{p.tahun_akademik}</div>
                            </td>
                            <td style={{ padding: "14px 16px", verticalAlign: "middle" }}>
                              <div style={{ fontWeight: 700, color: "#1e293b" }}>{p.nama_pemohon}</div>
                              <div style={{ fontSize: 12, color: "#64748b" }}>{p.unit}</div>
                            </td>
                            <td style={{ padding: "14px 16px", textAlign: "center", verticalAlign: "middle" }}>
                              <div style={{ fontWeight: 700, color: "#0f172a" }}>{items.length} Barang</div>
                              <div style={{ fontSize: 12, color: "#64748b" }}>Total {totalQty} Unit</div>
                            </td>
                            <td style={{ padding: "14px 16px", textAlign: "center", verticalAlign: "middle" }}>
                              {renderPengajuanBadge(p)}
                            </td>
                            <td style={{ padding: "14px 16px", textAlign: "center", verticalAlign: "middle" }}>
                              <button
                                type="button"
                                onClick={() => toggleExpand(p.id)}
                                style={{
                                  background: isExpanded ? "#e2e8f0" : "#005826",
                                  color: isExpanded ? "#0f172a" : "#ffffff",
                                  border: "none",
                                  borderRadius: 8,
                                  padding: "7px 14px",
                                  fontSize: 12.5,
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  boxShadow: isExpanded ? "none" : "0 2px 4px rgba(0,88,38,0.2)",
                                }}
                              >
                                {isExpanded ? "Tutup" : "Lihat Detail"}
                              </button>
                            </td>
                          </tr>

                          {/* Expanded detail row in table view */}
                          {isExpanded && (
                            <tr style={{ borderBottom: "2px solid #e2e8f0", background: "#f8fafc" }}>
                              <td colSpan={5} style={{ padding: "0 16px 16px 16px" }}>
                                <div
                                  style={{
                                    border: "1px solid #cbd5e1",
                                    borderRadius: 10,
                                    overflow: "hidden",
                                    background: "#ffffff",
                                  }}
                                >
                                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                                    <thead>
                                      <tr style={{ background: "#f1f5f9", color: "#475569" }}>
                                        <th style={{ padding: "8px 12px", width: 40, textAlign: "center" }}>No</th>
                                        <th style={{ padding: "8px 12px", textAlign: "left" }}>Nama Barang</th>
                                        <th style={{ padding: "8px 12px", textAlign: "center" }}>Satuan</th>
                                        <th style={{ padding: "8px 12px", textAlign: "center" }}>Sisa Awal</th>
                                        <th style={{ padding: "8px 12px", textAlign: "center", background: "#f0fdf4", color: "#166534" }}>
                                          Klaim Disetujui
                                        </th>
                                        <th style={{ padding: "8px 12px", textAlign: "center", background: "#eff6ff", color: "#1d4ed8" }}>
                                          Stok Akhir
                                        </th>
                                        <th style={{ padding: "8px 12px", textAlign: "center" }}>Status</th>
                                        <th style={{ padding: "8px 12px", textAlign: "center", width: 120 }}>Aksi</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {items.map((item, idx) => {
                                        const nama = item.barang?.nama || `Barang #${item.barang_id}`;
                                        const kode = item.barang?.kode || "-";
                                        const satuan = item.barang?.satuan || "Pcs";
                                        const sisaAwal = item.sisa_stok_sekarang ?? item.sisa_stok ?? 0;
                                        const qtyKlaim = item.qty_klaim ?? item.jumlah_disetujui ?? item.jumlah_diajukan;
                                        const sisaAkhir = sisaAwal + qtyKlaim;
                                        const isClaimed = Boolean(item.is_claimed);
                                        const isItemProcessing = processingItemId === item.id;

                                        return (
                                          <tr key={item.id || idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                            <td style={{ padding: "8px 12px", textAlign: "center", color: "#94a3b8" }}>
                                              {idx + 1}
                                            </td>
                                            <td style={{ padding: "8px 12px" }}>
                                              <span style={{ fontWeight: 600, color: "#1e293b" }}>{nama}</span>
                                              <span style={{ fontSize: 11, color: "#94a3b8", marginLeft: 6 }}>({kode})</span>
                                            </td>
                                            <td style={{ padding: "8px 12px", textAlign: "center" }}>{satuan}</td>
                                            <td style={{ padding: "8px 12px", textAlign: "center", fontWeight: 600 }}>{sisaAwal}</td>
                                            <td style={{ padding: "8px 12px", textAlign: "center", fontWeight: 800, color: "#15803d", background: "#f0fdf4" }}>
                                              +{qtyKlaim}
                                            </td>
                                            <td style={{ padding: "8px 12px", textAlign: "center", fontWeight: 800, color: "#0369a1", background: "#eff6ff" }}>
                                              {sisaAkhir}
                                            </td>
                                            <td style={{ padding: "8px 12px", textAlign: "center" }}>
                                              {isClaimed ? (
                                                <span style={{ fontSize: 11, fontWeight: 700, color: "#166534", background: "#dcfce7", padding: "2px 6px", borderRadius: 4 }}>
                                                  Terklaim
                                                </span>
                                              ) : (
                                                <span style={{ fontSize: 11, fontWeight: 600, color: "#92400e", background: "#fef3c7", padding: "2px 6px", borderRadius: 4 }}>
                                                  Menunggu
                                                </span>
                                              )}
                                            </td>
                                            <td style={{ padding: "8px 12px", textAlign: "center" }}>
                                              {isClaimed ? (
                                                <span style={{ color: "#94a3b8", fontSize: 11.5 }}>Selesai</span>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => handleKlaimItem(p, item)}
                                                  disabled={isItemProcessing}
                                                  style={{
                                                    background: isItemProcessing ? "#94a3b8" : "#16a34a",
                                                    color: "#ffffff",
                                                    border: "none",
                                                    borderRadius: 6,
                                                    padding: "5px 10px",
                                                    fontSize: 11.5,
                                                    fontWeight: 700,
                                                    cursor: isItemProcessing ? "not-allowed" : "pointer",
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    gap: 4,
                                                  }}
                                                >
                                                  Klaim
                                                </button>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
