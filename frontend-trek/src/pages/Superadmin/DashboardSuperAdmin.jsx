import DesktopSidebarToggle from '../../components/DesktopSidebarToggle';
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  FaClipboardCheck,
  FaFileAlt,
  FaBoxes,
  FaUsers,
  FaHeadset,
  FaCheckCircle,
  FaArrowRight,
  FaSyncAlt,
  FaHistory,
  FaBell
} from "react-icons/fa";

import "../../css/layout.css";
import "../../css/DashboardSuperadmin.css";
import RoleSwitcher from "../../components/RoleSwitcher";
import SidebarLogo from "../../components/SidebarLogo";
import useSupportUnread from "../../hooks/useSupportUnread";
import useRealtimeNotifications from "../../hooks/useRealtimeNotifications";
import api from "../../api";

export default function DashboardSuperAdmin() {
  const navigate = useNavigate();
  const location = useLocation();

  // =========================
  // USER (localStorage)
  // =========================
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const userId = user?.id;
  const userRole = String(user?.role || "").toLowerCase().replace(/[\s_]+/g, "");
  const { supportUnreadCount } = useSupportUnread("superadmin");

  // =========================
  // SECURITY GUARD
  // =========================
  useEffect(() => {
    if (!userId) {
      navigate("/", { replace: true });
      return;
    }
    if (userRole !== "superadmin") {
      alert("Akses ditolak. Halaman ini khusus Super Admin.");
      navigate("/", { replace: true });
    }
  }, [userId, userRole, navigate]);

  // =========================
  // DASHBOARD DATA STATE
  // =========================
  const [summaryData, setSummaryData] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [loadingNotif, setLoadingNotif] = useState(false);
  const { notifications: sseNotifs } = useRealtimeNotifications("superadmin");

  useEffect(() => {
    if (sseNotifs && sseNotifs.length > 0) {
      setNotifications(sseNotifs);
    }
  }, [sseNotifs]);

  // =========================
  // FETCH DASHBOARD SUMMARY
  // =========================
  const fetchDashboardSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const res = await api.get("/superadmin/dashboard-summary");
      if (res.data?.success) {
        setSummaryData(res.data.data);
      }
    } catch (err) {
      console.error("Gagal mengambil data dashboard superadmin:", err);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  // =========================
  // FETCH NOTIFICATIONS
  // =========================
  const fetchNotifications = useCallback(async () => {
    if (!userId) return;
    setLoadingNotif(true);
    try {
      const res = await api.get(`/notifications?user_id=${userId}`);
      setNotifications(res.data?.notifications || []);
    } catch (err) {
      console.error("Gagal memuat notifikasi:", err);
    } finally {
      setLoadingNotif(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchDashboardSummary();
    fetchNotifications();
  }, [fetchDashboardSummary, fetchNotifications]);

  // Format Currency
  const formatRupiah = (num) => {
    if (!num) return "0";
    return Number(num).toLocaleString("id-ID");
  };

  const metrics = summaryData?.metrics || {};
  const pendingApprovals = summaryData?.pending_approvals || [];
  const recentLogs = summaryData?.recent_logs || [];
  const unreadNotifCount = notifications.filter((n) => !n.is_read).length;

  // =========================
  // MENU SIDEBAR
  // =========================
  const sidebarMenus = useMemo(() => {
    return [
      { label: "Dashboard Super Admin", to: "/dashboardsuperadmin", active: true },
      { label: "Monitoring Admin & User", to: "/superadmin/monitoring" },
      { label: "Data ATK User", to: "/superadmin/data-atk-user" },
      { label: "Master Data", to: "/superadmin/master-data" },
      { label: "Data Barang", to: "/superadmin/data-barang" },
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

  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);

  return (
    <div className="layout">
      <DesktopSidebarToggle isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />

      {/* ===================== SIDEBAR ===================== */}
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

      {/* ===================== MAIN ===================== */}
      <main className={`main ${!isSidebarOpen ? 'expanded' : ''}`}>
        {/* TOPBAR */}
        <header className={`topbar ${!isSidebarOpen ? 'expanded' : ''}`}>
          <div className="topbar-left-wrapper">
            <button 
              className={`hamburger-menu ${isSidebarOpen ? 'open' : ''}`} 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              aria-label="Toggle Sidebar"
            >
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
            </button>
            <div>
              <div className="topbar-title">Dashboard Super Admin</div>
              <div className="topbar-sub">
                Pusat pengawasan operasional dan master kontrol sistem pengadaan ATK.
              </div>
            </div>
          </div>
          <div className="topbar-right">
            <img src="/LogoYarsiFull.jpeg" alt="Logo Universitas YARSI" className="topbar-logo-full" />
            <span>Role: </span>
            <RoleSwitcher />
          </div>  
        </header>

        {/* CONTENT */}
        <section className="main-content">
          <div className="dashboard-sa-container">
            {/* ===== 1. WELCOME BANNER ===== */}
            <div className="sa-welcome-card">
              <div className="sa-welcome-info">
                <h2>Selamat Datang, {user?.name || "Super Admin"}! 👋</h2>
                <p>
                  Sistem Pengelolaan Pengadaan ATK &bull; Universitas YARSI
                </p>
              </div>

              <button 
                onClick={() => {
                  fetchDashboardSummary();
                  fetchNotifications();
                }}
                className="btn"
                style={{
                  background: "rgba(255,255,255,0.15)",
                  border: "1px solid rgba(255,255,255,0.25)",
                  color: "#fff",
                  padding: "9px 16px",
                  borderRadius: 10,
                  fontSize: 13,
                  fontWeight: 600,
                  boxShadow: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8
                }}
                title="Muat ulang data statistik"
              >
                <FaSyncAlt className={loadingSummary ? "fa-spin" : ""} />
                {loadingSummary ? "Memuat..." : "Refresh Data"}
              </button>
            </div>

            {/* ===== 2. KEY METRICS KPI GRID (5 CARDS IN 1 ROW) ===== */}
            <div className="sa-metrics-grid">
              {/* Card 1: Menunggu Approval Super Admin */}
              <div 
                className="sa-metric-card metric-amber"
                onClick={() => navigate("/approval")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaClipboardCheck />
                  </div>
                  {metrics.pending_approval > 0 ? (
                    <span className="sa-metric-tag" style={{ background: "#fef3c7", color: "#b45309" }}>
                      Perlu Tindakan
                    </span>
                  ) : (
                    <span className="sa-metric-tag" style={{ background: "#f0fdf4", color: "#15803d" }}>
                      Selesai
                    </span>
                  )}
                </div>
                <div>
                  <div className="sa-metric-label">Menunggu Approval</div>
                  <div className="sa-metric-value">{metrics.pending_approval ?? 0}</div>
                  <div className="sa-metric-sub">
                    <span>Pengajuan diverifikasi admin</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 2: Total Pengajuan */}
              <div 
                className="sa-metric-card metric-blue"
                onClick={() => navigate("/superadmin/monitoring")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaFileAlt />
                  </div>
                  <span className="sa-metric-tag">
                    {metrics.disetujui ?? 0} Disetujui
                  </span>
                </div>
                <div>
                  <div className="sa-metric-label">Total Pengajuan ATK</div>
                  <div className="sa-metric-value">{metrics.total_pengajuan ?? 0}</div>
                  <div className="sa-metric-sub">
                    <span>{metrics.diajukan ?? 0} Proses &bull; {metrics.ditolak ?? 0} Ditolak</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 3: Katalog & Stok ATK */}
              <div 
                className="sa-metric-card metric-green"
                onClick={() => navigate("/superadmin/daftar-barang")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaBoxes />
                  </div>
                  {metrics.low_stock_barang > 0 ? (
                    <span className="sa-metric-tag" style={{ background: "#fef2f2", color: "#dc2626" }}>
                      {metrics.low_stock_barang} Stok Kritis
                    </span>
                  ) : (
                    <span className="sa-metric-tag">Stok Aman</span>
                  )}
                </div>
                <div>
                  <div className="sa-metric-label">Katalog Barang ATK</div>
                  <div className="sa-metric-value">{metrics.total_barang ?? 0}</div>
                  <div className="sa-metric-sub">
                    <span>{metrics.total_stok_fisik ?? 0} Total unit barang fisik</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 4: Pengguna Sistem */}
              <div 
                className="sa-metric-card metric-purple"
                onClick={() => navigate("/tambahuser")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box" style={{ background: "linear-gradient(135deg, #4f46e5, #4338ca)" }}>
                    <FaUsers />
                  </div>
                  <span className="sa-metric-tag">
                    {metrics.admin_count ?? 0} Admin
                  </span>
                </div>
                <div>
                  <div className="sa-metric-label">Pengguna Terdaftar</div>
                  <div className="sa-metric-value">{metrics.total_users ?? 0}</div>
                  <div className="sa-metric-sub">
                    <span>{metrics.user_count ?? 0} Pemohon &bull; {metrics.superadmin_count ?? 0} Superadmin</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 5: Support Tickets */}
              <div 
                className="sa-metric-card metric-rose"
                onClick={() => navigate("/support")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaHeadset />
                  </div>
                  {metrics.open_tickets > 0 ? (
                    <span className="sa-metric-tag">
                      {metrics.open_tickets} Terbuka
                    </span>
                  ) : (
                    <span className="sa-metric-tag" style={{ background: "#f0fdf4", color: "#15803d" }}>
                      Tuntas
                    </span>
                  )}
                </div>
                <div>
                  <div className="sa-metric-label">Tiket Support & Kendala</div>
                  <div className="sa-metric-value">{metrics.open_tickets ?? 0}</div>
                  <div className="sa-metric-sub">
                    <span>Layanan tiket bantuan pengguna</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>
            </div>

            {/* ===== 3. ACTIONABLE SECTIONS (2 COLUMNS) ===== */}
            <div className="sa-dashboard-grid" style={{ gridTemplateColumns: "1.4fr 1fr" }}>
              {/* ===== KOLOM KIRI: NOTIFIKASI & PENGAJUAN MENUNGGU APPROVAL ===== */}
              <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                {/* 1. Section: Notifikasi Sistem */}
                <div className="sa-section-card">
                  <div className="sa-section-header">
                    <div className="sa-section-title">
                      <FaBell style={{ color: "#7c3aed" }} />
                      <span>Notifikasi ({unreadNotifCount} Belum Dibaca)</span>
                    </div>
                    <button
                      onClick={fetchNotifications}
                      className="sa-view-all-btn"
                      title="Segarkan notifikasi"
                    >
                      <FaSyncAlt className={loadingNotif ? "fa-spin" : ""} /> Segarkan
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="sa-empty-state">
                      <FaBell className="icon" />
                      <p>Tidak ada notifikasi baru.</p>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 300, overflowY: "auto" }}>
                      {notifications.slice(0, 5).map((n) => (
                        <div key={n.id} className={`sa-notif-item ${!n.is_read ? 'unread' : ''}`}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="sa-notif-title">{n.title || "Notifikasi Sistem"}</div>
                            <div className="sa-notif-msg">{n.message || n.pesan}</div>
                          </div>
                          <div className="sa-notif-time">
                            {n.created_at ? new Date(n.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short" }) : ""}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Section: Pengajuan Menunggu Approval */}
                <div className="sa-section-card">
                  <div className="sa-section-header">
                    <div className="sa-section-title">
                      <FaClipboardCheck style={{ color: "#d97706" }} />
                      <span>Pengajuan Menunggu Persetujuan Anda</span>
                    </div>
                    <button
                      onClick={() => navigate("/approval")}
                      className="sa-view-all-btn"
                    >
                      Buka Approval <FaArrowRight style={{ fontSize: 10 }} />
                    </button>
                  </div>

                  {pendingApprovals.length === 0 ? (
                    <div className="sa-empty-state">
                      <FaCheckCircle className="icon" style={{ color: "#16a34a" }} />
                      <p>Tidak ada pengajuan yang menunggu approval saat ini.</p>
                      <span style={{ fontSize: 12.5, color: "#94a3b8" }}>
                        Semua pengajuan yang diverifikasi admin telah Anda proses.
                      </span>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {pendingApprovals.map((item) => (
                        <div key={item.id} className="sa-approval-item">
                          <div className="sa-approval-info">
                            <div className="sa-approval-name">
                              {item.nama_pemohon} &bull; <span style={{ color: "#005826" }}>{item.unit || "-"}</span>
                            </div>
                            <div className="sa-approval-meta">
                              <span>T.A {item.tahun_akademik}</span>
                              <span>&bull;</span>
                              <span>{item.total_items} jenis barang</span>
                              <span>&bull;</span>
                              <strong style={{ color: "#0f172a" }}>Rp {formatRupiah(item.total_nilai)}</strong>
                              <span>&bull;</span>
                              <span>{item.created_at}</span>
                            </div>
                          </div>

                          <button
                            type="button"
                            className="sa-btn-approve-quick"
                            onClick={() => navigate("/approval")}
                          >
                            Review & Setujui
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ===== KOLOM KANAN: AUDIT LOGS ===== */}
              <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                {/* Section: Log Aktivitas Sistem (Audit Trail) */}
                <div className="sa-section-card">
                  <div className="sa-section-header">
                    <div className="sa-section-title">
                      <FaHistory style={{ color: "#0284c7" }} />
                      <span>Aktivitas Sistem Terbaru</span>
                    </div>
                    <button
                      onClick={() => navigate("/superadmin/monitoring")}
                      className="sa-view-all-btn"
                    >
                      Audit Trail <FaArrowRight style={{ fontSize: 10 }} />
                    </button>
                  </div>

                  {recentLogs.length === 0 ? (
                    <div className="sa-empty-state">
                      <FaHistory className="icon" />
                      <p>Belum ada catatan aktivitas sistem.</p>
                    </div>
                  ) : (
                    <div className="sa-log-list">
                      {recentLogs.map((log) => (
                        <div key={log.id} className="sa-log-item">
                          <div className="sa-log-dot" />
                          <div className="sa-log-content">
                            <div className="sa-log-desc">{log.description || log.action}</div>
                            <div className="sa-log-time">
                              {log.user_name} &bull; {log.time_ago}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}