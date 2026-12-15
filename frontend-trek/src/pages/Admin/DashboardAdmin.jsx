import DesktopSidebarToggle from '../../components/DesktopSidebarToggle';
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  FaCheckDouble,
  FaFileAlt,
  FaBoxes,
  FaLightbulb,
  FaHeadset,
  FaCheckCircle,
  FaArrowRight,
  FaSyncAlt,
  FaBell
} from "react-icons/fa";

import "../../css/layout.css";
import "../../css/DashboardSuperadmin.css";
import RoleSwitcher from "../../components/RoleSwitcher";
import SidebarLogo from "../../components/SidebarLogo";
import useSupportUnread from "../../hooks/useSupportUnread";
import useRealtimeNotifications from "../../hooks/useRealtimeNotifications";
import api from "../../api";

export default function DashboardAdmin() {
  const navigate = useNavigate();
  const location = useLocation();

  // =========================
  // USER (localStorage)
  // =========================
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const userId = user?.id;
  const userRole = String(user?.role || "").toLowerCase().replace(/[\s_]+/g, "");
  const { supportUnreadCount } = useSupportUnread("admin");

  // =========================
  // SECURITY GUARD
  // =========================
  useEffect(() => {
    if (!userId) {
      navigate("/", { replace: true });
      return;
    }
    if (userRole !== "admin" && userRole !== "superadmin") {
      alert("Akses ditolak. Halaman ini khusus Admin.");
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
  const { notifications: sseNotifs } = useRealtimeNotifications("admin");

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
      const res = await api.get("/admin/dashboard-summary");
      if (res.data?.success) {
        setSummaryData(res.data.data);
      }
    } catch (err) {
      console.error("Gagal mengambil data dashboard admin:", err);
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
  const pendingVerifications = summaryData?.pending_verifications || [];
  const recentUsulan = summaryData?.recent_usulan || [];
  const lowStockItems = summaryData?.low_stock_items || [];
  const unreadNotifCount = notifications.filter((n) => !n.is_read).length;

  // =========================
  // MENU SIDEBAR ADMIN
  // =========================
  const sidebarMenus = useMemo(() => {
    return [
      { label: "Dashboard Admin", to: "/dashboardadmin", active: true },
      { label: "Verifikasi Pengajuan", to: "/verifikasi" },
      { label: "Klaim Barang User", to: "/klaim-barang" },
      { label: "Monitoring Stok Real", to: "/monitoring-stok-real" },
      { label: "Kelola Barang ATK", to: "/kelola-barang" },
      { label: "Grafik Usulan Barang", to: "/grafik-usulan-barang" },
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
              <div className="topbar-title">Dashboard Admin</div>
              <div className="topbar-sub">
                Panel operasional verifikasi pengadaan dan pengelolaan stok ATK.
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
                <h2>Selamat Datang, {user?.name || "Admin ATK"}! 👋</h2>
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
              {/* Card 1: Menunggu Verifikasi Admin */}
              <div 
                className="sa-metric-card metric-amber"
                onClick={() => navigate("/verifikasi")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaCheckDouble />
                  </div>
                  {metrics.pending_verification > 0 ? (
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
                  <div className="sa-metric-label">Menunggu Verifikasi</div>
                  <div className="sa-metric-value">{metrics.pending_verification ?? 0}</div>
                  <div className="sa-metric-sub">
                    <span>Pengajuan baru dari unit</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 2: Total Pengajuan ATK */}
              <div 
                className="sa-metric-card metric-blue"
                onClick={() => navigate("/verifikasi")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaFileAlt />
                  </div>
                  <span className="sa-metric-tag">
                    {metrics.diverifikasi_admin ?? 0} Diverifikasi
                  </span>
                </div>
                <div>
                  <div className="sa-metric-label">Total Pengajuan ATK</div>
                  <div className="sa-metric-value">{metrics.total_pengajuan ?? 0}</div>
                  <div className="sa-metric-sub">
                    <span>{metrics.disetujui ?? 0} Disetujui Superadmin</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 3: Master Barang ATK */}
              <div 
                className="sa-metric-card metric-green"
                onClick={() => navigate("/kelola-barang")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaBoxes />
                  </div>
                  <span className="sa-metric-tag">
                    Master Data
                  </span>
                </div>
                <div>
                  <div className="sa-metric-label">Katalog Barang ATK</div>
                  <div className="sa-metric-value">{metrics.total_barang ?? 0}</div>
                  <div className="sa-metric-sub">
                    <span>Jenis item barang terdaftar</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 4: Usulan Barang Baru */}
              <div 
                className="sa-metric-card metric-purple"
                onClick={() => navigate("/grafik-usulan-barang")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box" style={{ background: "linear-gradient(135deg, #7c3aed, #6366f1)" }}>
                    <FaLightbulb />
                  </div>
                  <span className="sa-metric-tag">
                    Permintaan
                  </span>
                </div>
                <div>
                  <div className="sa-metric-label">Usulan Barang Unit</div>
                  <div className="sa-metric-value">{metrics.total_usulan_barang ?? 0}</div>
                  <div className="sa-metric-sub">
                    <span>Usulan item baru dari pemohon</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 5: Tiket Support & Kendala */}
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
                    <span>Layanan bantuan & pesan user</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>
            </div>

            {/* ===== 3. ACTIONABLE SECTIONS (2 COLUMNS) ===== */}
            <div className="sa-dashboard-grid" style={{ gridTemplateColumns: "1.4fr 1fr" }}>
              {/* ===== KOLOM KIRI: NOTIFIKASI & PENGAJUAN MENUNGGU VERIFIKASI ===== */}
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
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 280, overflowY: "auto" }}>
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

                {/* 2. Section: Pengajuan Menunggu Verifikasi Admin */}
                <div className="sa-section-card">
                  <div className="sa-section-header">
                    <div className="sa-section-title">
                      <FaCheckDouble style={{ color: "#d97706" }} />
                      <span>Pengajuan Menunggu Verifikasi Anda</span>
                    </div>
                    <button
                      onClick={() => navigate("/verifikasi")}
                      className="sa-view-all-btn"
                    >
                      Buka Verifikasi <FaArrowRight style={{ fontSize: 10 }} />
                    </button>
                  </div>

                  {pendingVerifications.length === 0 ? (
                    <div className="sa-empty-state">
                      <FaCheckCircle className="icon" style={{ color: "#16a34a" }} />
                      <p>Tidak ada pengajuan yang menunggu verifikasi saat ini.</p>
                      <span style={{ fontSize: 12.5, color: "#94a3b8" }}>
                        Semua pengajuan yang masuk dari unit telah Anda verifikasi.
                      </span>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {pendingVerifications.map((item) => (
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
                            onClick={() => navigate("/verifikasi")}
                          >
                            Verifikasi Sekarang
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ===== KOLOM KANAN: USULAN BARANG DARI UNIT ===== */}
              <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                {/* Section: Usulan Barang Terbaru dari Unit */}
                <div className="sa-section-card">
                  <div className="sa-section-header">
                    <div className="sa-section-title">
                      <FaLightbulb style={{ color: "#7c3aed" }} />
                      <span>Usulan Barang Terbaru dari Unit</span>
                    </div>
                    <button
                      onClick={() => navigate("/grafik-usulan-barang")}
                      className="sa-view-all-btn"
                    >
                      Grafik Usulan <FaArrowRight style={{ fontSize: 10 }} />
                    </button>
                  </div>

                  {recentUsulan.length === 0 ? (
                    <div className="sa-empty-state">
                      <FaLightbulb className="icon" />
                      <p>Belum ada usulan barang baru.</p>
                      <span style={{ fontSize: 12.5, color: "#94a3b8" }}>
                        Usulan barang ATK baru yang diajukan pemohon akan muncul di sini.
                      </span>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {recentUsulan.map((u) => (
                        <div key={u.id} className="sa-log-item" style={{ background: "#fdf4ff", borderColor: "#f5d0fe" }}>
                          <div className="sa-log-dot" style={{ background: "#a855f7" }} />
                          <div className="sa-log-content">
                            <div className="sa-log-desc" style={{ color: "#581c87", fontSize: 13.5 }}>
                              {u.nama_barang}
                            </div>
                            <div className="sa-log-time">
                              Diusulkan oleh: <strong>{u.user_name}</strong> ({u.user_unit}) &bull; {u.created_at}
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