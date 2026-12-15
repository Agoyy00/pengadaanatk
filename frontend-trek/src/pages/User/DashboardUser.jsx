import DesktopSidebarToggle from '../../components/DesktopSidebarToggle';
import React, { useEffect, useState, useMemo, useCallback } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  FaClipboardList,
  FaHistory,
  FaBoxes,
  FaHeadset,
  FaSyncAlt,
  FaArrowRight,
  FaBell
} from "react-icons/fa";

import "../../css/DashboardUser.css";
import "../../css/layout.css";
import "../../css/DashboardSuperadmin.css";
import RoleSwitcher from "../../components/RoleSwitcher";
import PeriodeTimer from "../../components/PeriodeTimer";
import SidebarLogo from "../../components/SidebarLogo";
import useSupportUnread from "../../hooks/useSupportUnread";
import useRealtimeNotifications from "../../hooks/useRealtimeNotifications";
import api from "../../api";

export default function DashboardUser() {
  const navigate = useNavigate();
  const location = useLocation();
  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;
  const user = currentUser;
  const userId = user?.id;
  const normalizeRole = (r) => String(r || "").toLowerCase().replace(/[\s_]+/g, "");
  const activeRole = normalizeRole(currentUser?.role);
  const { supportUnreadCount } = useSupportUnread(activeRole);

  const [loading, setLoading] = useState(true);
  const [allPengajuan, setAllPengajuan] = useState([]);
  const [latestPengajuan, setLatestPengajuan] = useState(null);
  const [statusText, setStatusText] = useState("");
  const [notifText, setNotifText] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [periodeOpen, setPeriodeOpen] = useState(false);
  const [periodeData, setPeriodeData] = useState(null);
  const [periodeMessage, setPeriodeMessage] = useState("");
  const [hasStockOpname, setHasStockOpname] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [loadingNotif, setLoadingNotif] = useState(false);
  const [userTickets, setUserTickets] = useState([]);
  const { notifications: sseNotifs } = useRealtimeNotifications("user");

  useEffect(() => {
    if (sseNotifs && sseNotifs.length > 0) {
      const filtered = sseNotifs.filter((n) => {
        const title = (n.title || "").toLowerCase();
        const msg = (n.message || n.pesan || "").toLowerCase();
        if (title.includes("tiket support baru")) return false;
        if (msg.startsWith("user ") && msg.includes("membuat tiket")) return false;
        if (msg.startsWith("user ") && msg.includes("mengirim balasan")) return false;
        return true;
      });
      setNotifications(filtered);
    }
  }, [sseNotifs]);

  // =========================
  // LOAD DASHBOARD DATA
  // =========================
  const loadDashboardData = useCallback(async (showNotification = false) => {
    if (!userId) {
      setErrorMsg("User belum login.");
      setLoading(false);
      return;
    }

    try {
      const [resPeriode, resPengajuan, resNotif, resTickets] = await Promise.allSettled([
        api.get("/periode/active"),
        api.get(`/pengajuan?user_id=${userId}`),
        api.get(`/notifications?user_id=${userId}&role=user`),
        api.get("/support-tickets"),
      ]);

      // 1. PERIODE
      if (resPeriode.status === "fulfilled") {
        const pData = resPeriode.value.data;
        const isOpen = pData.is_open === true || pData.is_open === 1 || pData.is_open === "1" || pData.is_open === "open";
        setPeriodeOpen(isOpen);
        setPeriodeData(pData.periode || null);
        setPeriodeMessage(pData.message || "");

        if (isOpen) {
          const tahun = pData.periode?.tahun_akademik || "";
          try {
            const checkRes = await api.get(`/pengajuan/check/${userId}?tahun=${encodeURIComponent(tahun)}`);
            if (checkRes.data) {
              setHasStockOpname(checkRes.data.has_stock_opname === true);
            }
          } catch (e) {
            console.error("Gagal check stock opname:", e);
          }
        }
      }

      // 2. PENGAJUAN
      if (resPengajuan.status === "fulfilled") {
        const data = resPengajuan.value.data;
        if (Array.isArray(data)) {
          setAllPengajuan(data);
          if (data.length === 0) {
            setLatestPengajuan(null);
            setStatusText("Anda belum memiliki pengajuan ATK pada periode ini.");
          } else {
            const latest = data[0];
            setLatestPengajuan(latest);

            let statusLabel = "";
            switch (latest.status) {
              case "pending":
              case "diajukan":
                statusLabel = "Pengajuan Anda sudah dikirim dan menunggu verifikasi admin.";
                break;
              case "diverifikasi":
              case "diverifikasi_admin":
                statusLabel = "Pengajuan Anda telah diverifikasi oleh admin dan menunggu persetujuan super admin.";
                break;
              case "ditolak":
              case "ditolak_admin":
                statusLabel = "Pengajuan Anda DITOLAK. Silakan periksa catatan revisi atau hubungi admin.";
                break;
              case "disetujui":
                statusLabel = "Pengajuan Anda DISETUJUI. Proses pengadaan akan dilanjutkan.";
                break;
              default:
                statusLabel = `Status pengajuan Anda: ${latest.status}`;
            }
            setStatusText(statusLabel);

            const storageKey = `pengajuan_status_${latest.id}`;
            const prevStatus = localStorage.getItem(storageKey);

            if (showNotification && prevStatus && prevStatus !== latest.status) {
              setNotifText(`Status pengajuan Anda telah berubah menjadi "${latest.status.toUpperCase()}".`);
            }

            localStorage.setItem(storageKey, latest.status);
          }
        }
      }

      // 3. NOTIFIKASI
      if (resNotif.status === "fulfilled") {
        const rawNotifs = resNotif.value.data?.notifications || [];
        const filtered = rawNotifs.filter((n) => {
          const title = (n.title || "").toLowerCase();
          const msg = (n.message || n.pesan || "").toLowerCase();
          if (title.includes("tiket support baru")) return false;
          if (msg.startsWith("user ") && msg.includes("membuat tiket")) return false;
          if (msg.startsWith("user ") && msg.includes("mengirim balasan")) return false;
          return true;
        });
        setNotifications(filtered);
      }

      // 4. TICKETS
      if (resTickets.status === "fulfilled") {
        const tData = resTickets.value.data;
        setUserTickets(Array.isArray(tData) ? tData : (tData?.data || []));
      }

    } catch (err) {
      console.error("Gagal mengambil dashboard data:", err);
      setErrorMsg("Terjadi kesalahan jaringan.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadDashboardData(false);
  }, [loadDashboardData]);

  // Format Currency
  const formatRupiah = (num) => {
    if (!num) return "0";
    return Number(num).toLocaleString("id-ID");
  };

  const revisedItems =
    latestPengajuan?.items?.filter(
      (item) =>
        item.jumlah_disetujui !== null &&
        item.jumlah_disetujui !== item.jumlah_diajukan
    ) || [];

  const unreadNotifCount = notifications.filter((n) => !n.is_read).length;

  const sidebarMenus = useMemo(() => {
    return [
      { label: "Dashboard User", to: "/dashboarduser", active: true },
      { label: "Stock Opname Barang", to: "/stock-opname" },
      { label: "Buat Pengajuan Baru", to: "/pengajuan" },
      { label: "Riwayat Pengajuan", to: "/riwayat" },
      { label: "Data ATK", to: "/data-atk" },
      { label: "Template Dokumen", to: "/template-dokumen" },
      { label: "Support", to: "/support" },
    ];
  }, []);

  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);

  const handleQuickAction = (action) => {
    if (action === "stock-opname") {
      navigate("/stock-opname");
    } else if (action === "pengajuan-manual") {
      navigate("/pengajuan");
    } else if (action === "riwayat") {
      navigate("/riwayat");
    } else if (action === "template") {
      navigate("/template-dokumen");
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

      {/* MAIN */}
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
              <div className="topbar-title">Dashboard Pemohon</div>
              <div className="topbar-sub">
                Selamat datang: {currentUser?.name || "Pemohon ATK"}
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

        {/* CONTENT */}
        <section className="main-content">
          <div className="dashboard-sa-container">
            {/* ===== 1. WELCOME BANNER ===== */}
            <div className="sa-welcome-card">
              <div className="sa-welcome-info">
                <h2>Selamat Datang, {currentUser?.name || "Pemohon ATK"}! 👋</h2>
                <p>
                  Unit: <strong>{currentUser?.unit || "-"}</strong> &bull; Sistem Pengadaan ATK Universitas YARSI
                </p>
              </div>

              <button 
                onClick={() => loadDashboardData(false)}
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
                  gap: 8,
                  cursor: "pointer",
                }}
                title="Muat ulang data dashboard"
              >
                <FaSyncAlt className={loading ? "fa-spin" : ""} /> Refresh Data
              </button>
            </div>

            {/* ===== 2. KEY METRICS KPI GRID (4 CARDS IN 1 ROW) ===== */}
            <div className="sa-metrics-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
              {/* Card 1: Status Pengajuan Periode Ini */}
              <div 
                className="sa-metric-card metric-amber"
                onClick={() => navigate(latestPengajuan ? "/riwayat" : "/pengajuan")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaClipboardList />
                  </div>
                  <span className="sa-metric-tag" style={{
                    background: latestPengajuan ? "#f0fdf4" : "#fef3c7",
                    color: latestPengajuan ? "#15803d" : "#b45309"
                  }}>
                    {latestPengajuan ? latestPengajuan.status.toUpperCase() : "BELUM ADA"}
                  </span>
                </div>
                <div>
                  <div className="sa-metric-label">Pengajuan Periode Ini</div>
                  <div className="sa-metric-value" style={{ fontSize: 19 }}>
                    {latestPengajuan ? (latestPengajuan.status.toUpperCase()) : "Belum Diajukan"}
                  </div>
                  <div className="sa-metric-sub">
                    <span>{latestPengajuan ? `T.A ${latestPengajuan.tahun_akademik}` : "Periode berjalan"}</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 2: Total Riwayat Pengajuan */}
              <div 
                className="sa-metric-card metric-blue"
                onClick={() => navigate("/riwayat")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaHistory />
                  </div>
                  <span className="sa-metric-tag">
                    Semua Periode
                  </span>
                </div>
                <div>
                  <div className="sa-metric-label">Riwayat Pengajuan Saya</div>
                  <div className="sa-metric-value">{allPengajuan.length}</div>
                  <div className="sa-metric-sub">
                    <span>Total pengajuan terkirim</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 3: Total Item Diajukan Terakhir */}
              <div 
                className="sa-metric-card metric-green"
                onClick={() => navigate(latestPengajuan ? "/riwayat" : "/pengajuan")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaBoxes />
                  </div>
                  <span className="sa-metric-tag">
                    Item ATK
                  </span>
                </div>
                <div>
                  <div className="sa-metric-label">Item Pengadaan Terkini</div>
                  <div className="sa-metric-value">{latestPengajuan?.items?.length || 0}</div>
                  <div className="sa-metric-sub">
                    <span>{latestPengajuan ? `Rp ${formatRupiah(latestPengajuan.total_nilai)}` : "Belum ada item"}</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>

              {/* Card 4: Support & Bantuan */}
              <div 
                className="sa-metric-card metric-rose"
                onClick={() => navigate("/support")}
                style={{ cursor: "pointer" }}
              >
                <div className="sa-metric-top">
                  <div className="sa-metric-icon-box">
                    <FaHeadset />
                  </div>
                  <span className="sa-metric-tag">
                    Bantuan
                  </span>
                </div>
                <div>
                  <div className="sa-metric-label">Tiket Support Saya</div>
                  <div className="sa-metric-value">{userTickets.length}</div>
                  <div className="sa-metric-sub">
                    <span>Layanan bantuan tim admin</span>
                    <FaArrowRight style={{ fontSize: 10, marginLeft: "auto" }} />
                  </div>
                </div>
              </div>
            </div>

            {/* ===== 3. PERIODE STATUS & STEP PROGRESS (ESSENTIAL FLOW) ===== */}
            {!periodeOpen && (
              <div
                style={{
                  background: "#fffbeb",
                  border: "1px solid #fde68a",
                  borderRadius: 14,
                  padding: "16px 20px",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <div>
                  <h4 style={{ margin: 0, color: "#92400e", fontSize: 15, fontWeight: 700 }}>
                    Periode Pengajuan Tertutup
                  </h4>
                  <p style={{ margin: "4px 0 0", color: "#a16207", fontSize: 13.5 }}>
                    {periodeMessage || "Saat ini pengajuan ATK belum dibuka. Silakan tunggu hingga periode dibuka oleh admin."}
                  </p>
                </div>
              </div>
            )}

            {/* STEP PROGRESS */}
            {periodeOpen && (
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 14,
                  padding: "16px 20px",
                }}
              >
                <h4 style={{ margin: "0 0 12px 0", fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
                  Langkah Pengajuan ATK
                </h4>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {[
                    { step: 1, label: "Periode Dibuka", done: periodeOpen },
                    { step: 2, label: "Stock Opname", done: hasStockOpname },
                    { step: 3, label: "Buat Pengajuan", done: !!latestPengajuan },
                    { step: 4, label: "Verifikasi & Approval", done: latestPengajuan?.status === "disetujui" },
                  ].map((item) => (
                    <div
                      key={item.step}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "6px 12px",
                        borderRadius: 8,
                        background: item.done ? "#f0fdf4" : "#f8fafc",
                        border: `1px solid ${item.done ? "#bbf7d0" : "#e2e8f0"}`,
                      }}
                    >
                      <div
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: "50%",
                          background: item.done ? "#16a34a" : "#94a3b8",
                          color: "#fff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        {item.done ? "✓" : item.step}
                      </div>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: item.done ? "#15803d" : "#64748b",
                        }}
                      >
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>

                {!hasStockOpname && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: "8px 12px",
                      background: "#fef2f2",
                      border: "1px solid #fecaca",
                      borderRadius: 8,
                      fontSize: 13,
                      color: "#991b1b",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span>
                      <b>Langkah selanjutnya:</b> lakukan Stock Opname Barang terlebih dahulu agar Anda dapat membuat pengajuan ATK.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* NOTIFICATION BANNER IF STATUS CHANGED */}
            {notifText && (
              <div className="notif-banner">
                <span>{notifText}</span>
                <button
                  type="button"
                  className="notif-close"
                  onClick={() => setNotifText("")}
                >
                  ×
                </button>
              </div>
            )}

            {/* ===== 4. ACTIONABLE SECTIONS (2 COLUMNS) ===== */}
            <div className="sa-dashboard-grid" style={{ gridTemplateColumns: "1.4fr 1fr" }}>
              {/* ===== KOLOM KIRI: STATUS PENGAJUAN & QUICK LINKS ===== */}
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {/* STATUS PENGAJUAN CARD */}
                <div className="sa-section-card">
                  <div className="sa-section-header">
                    <div className="sa-section-title">
                      <FaClipboardList style={{ color: "#005826" }} />
                      <span>Status Pengajuan Anda</span>
                    </div>
                    {latestPengajuan && (
                      <button
                        onClick={() => navigate("/riwayat")}
                        className="sa-view-all-btn"
                      >
                        Lihat Riwayat <FaArrowRight style={{ fontSize: 10 }} />
                      </button>
                    )}
                  </div>

                  <div className="info-banner" style={{ margin: 0 }}>
                    Pengajuan ATK hanya dapat dilakukan{" "}
                    <b>1 kali dalam 1 periode tahun akademik</b>. Pastikan data yang
                    Anda isi sudah benar sebelum mengirim.
                  </div>

                  {loading ? (
                    <p style={{ margin: "10px 0", color: "#64748b" }}>Sedang memuat data pengajuan...</p>
                  ) : errorMsg ? (
                    <p className="error-text">{errorMsg}</p>
                  ) : latestPengajuan ? (
                    <div className="status-card" style={{ border: "none", padding: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          gap: 12,
                          marginBottom: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <div
                          style={{
                            background: "#f8fafc",
                            border: "1px solid #e2e8f0",
                            borderRadius: 10,
                            padding: "10px 14px",
                            flex: 1,
                            minWidth: 140,
                          }}
                        >
                          <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>
                            Tahun Akademik
                          </div>
                          <div style={{ fontWeight: 700, fontSize: 14, color: "#0f172a" }}>
                            {latestPengajuan.tahun_akademik}
                          </div>
                        </div>
                        <div
                          style={{
                            background: "#f8fafc",
                            border: "1px solid #e2e8f0",
                            borderRadius: 10,
                            padding: "10px 14px",
                            flex: 1,
                            minWidth: 140,
                          }}
                        >
                          <div style={{ fontSize: 12, color: "#64748b", marginBottom: 2 }}>
                            Status Saat Ini
                          </div>
                          <div style={{ fontWeight: 700, fontSize: 14, color: "#0f172a" }}>
                            <span
                              className={`badge-status status-${latestPengajuan.status}`}
                              style={{ marginRight: 6 }}
                            >
                              {latestPengajuan.status.toUpperCase()}
                            </span>
                          </div>
                        </div>
                      </div>

                      <p style={{ margin: "0 0 12px 0", fontSize: 13.5, color: "#334155" }}>
                        {statusText}
                      </p>

                      {/* Progress timeline */}
                      <div
                        style={{
                          display: "flex",
                          gap: 6,
                          marginBottom: 16,
                          flexWrap: "wrap",
                        }}
                      >
                        {[
                          { label: "Diajukan", done: ["diajukan", "diverifikasi", "diverifikasi_admin", "disetujui"].includes(latestPengajuan.status) },
                          { label: "Diverifikasi Admin", done: ["diverifikasi", "diverifikasi_admin", "disetujui"].includes(latestPengajuan.status) },
                          { label: "Disetujui Superadmin", done: latestPengajuan.status === "disetujui" },
                        ].map((s, idx) => (
                          <div
                            key={idx}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              padding: "6px 12px",
                              borderRadius: 8,
                              background: s.done ? "#f0fdf4" : "#f8fafc",
                              border: `1px solid ${s.done ? "#bbf7d0" : "#e2e8f0"}`,
                            }}
                          >
                            <div
                              style={{
                                width: 18,
                                height: 18,
                                borderRadius: "50%",
                                background: s.done ? "#16a34a" : "#94a3b8",
                                color: "#fff",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 10,
                                fontWeight: 700,
                              }}
                            >
                              {s.done ? "✓" : idx + 1}
                            </div>
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: s.done ? "#15803d" : "#64748b",
                              }}
                            >
                              {s.label}
                            </span>
                          </div>
                        ))}
                      </div>

                      {revisedItems.length > 0 && (
                        <div className="revisi-block" style={{ borderRadius: 10 }}>
                          <p style={{ marginTop: 8, marginBottom: 4, fontSize: 13 }}>
                            <strong>
                              Beberapa barang pada pengajuan ini telah direvisi oleh admin:
                            </strong>
                          </p>
                          <ul style={{ paddingLeft: 20, marginTop: 0, fontSize: 12.5 }}>
                            {revisedItems.map((item) => {
                              const namaBarang = item.barang?.nama ?? "Barang";
                              const satuan = item.barang?.satuan ?? "";

                              return (
                                <li key={item.id}>
                                  {namaBarang} — diajukan{" "}
                                  <strong>
                                    {item.jumlah_diajukan} {satuan}
                                  </strong>
                                  , disetujui{" "}
                                  <strong>
                                    {item.jumlah_disetujui} {satuan}
                                  </strong>
                                  {item.catatan_revisi && (
                                    <div className="revisi-note">
                                      Alasan revisi: {item.catatan_revisi}
                                    </div>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}

                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => navigate("/riwayat")}
                        style={{ marginTop: 12, borderRadius: 8, fontSize: 13 }}
                      >
                        Lihat Detail Pengajuan &rarr;
                      </button>
                    </div>
                  ) : (
                    <div
                      style={{
                        background: "#f8fafc",
                        border: "1px dashed #cbd5e1",
                        borderRadius: 12,
                        padding: "24px 20px",
                        textAlign: "center",
                      }}
                    >
                      <p style={{ margin: "0 0 12px 0", fontSize: 14, color: "#475569" }}>
                        Anda belum memiliki pengajuan ATK pada periode ini.
                      </p>
                      {hasStockOpname && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => navigate("/pengajuan")}
                          style={{ borderRadius: 8, fontSize: 13 }}
                        >
                          Buat Pengajuan Pertama
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* QUICK NAV LINKS */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: 12,
                  }}
                >
                  {[
                    { label: "Stock Opname", to: "/stock-opname", color: "#dc2626", desc: "Cek fisik awal periode" },
                    { label: "Buat Pengajuan", to: "/pengajuan", color: "#2563eb", desc: "Ajukan daftar kebutuhan" },
                    { label: "Riwayat Pengajuan", to: "/riwayat", color: "#9333ea", desc: "Pantau histori status" },
                    { label: "Template Dokumen", to: "/template-dokumen", color: "#ea580c", desc: "Unduh format berkas" },
                  ].map((item) => (
                    <div
                      key={item.label}
                      onClick={() => navigate(item.to)}
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e2e8f0",
                        borderRadius: 12,
                        padding: "14px 16px",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                        transition: "all 0.2s ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = "translateY(-2px)";
                        e.currentTarget.style.boxShadow = "0 6px 16px rgba(0,0,0,0.06)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = "translateY(0)";
                        e.currentTarget.style.boxShadow = "none";
                      }}
                    >
                      <span style={{ fontSize: 14, fontWeight: 700, color: item.color }}>
                        {item.label} &rarr;
                      </span>
                      <span style={{ fontSize: 12, color: "#64748b" }}>
                        {item.desc}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* ===== KOLOM KANAN: NOTIFIKASI & RIWAYAT TERAKHIR ===== */}
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {/* PUSAT NOTIFIKASI */}
                <div className="sa-section-card">
                  <div className="sa-section-header">
                    <div className="sa-section-title">
                      <FaBell style={{ color: "#7c3aed" }} />
                      <span>Notifikasi ({unreadNotifCount} Belum Dibaca)</span>
                    </div>
                    <button
                      onClick={() => loadDashboardData(false)}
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

                {/* RIWAYAT PENGAJUAN SAYA (RINGKASAN) */}
                <div className="sa-section-card">
                  <div className="sa-section-header">
                    <div className="sa-section-title">
                      <FaHistory style={{ color: "#0284c7" }} />
                      <span>Riwayat Pengajuan Sebelumnya</span>
                    </div>
                    <button
                      onClick={() => navigate("/riwayat")}
                      className="sa-view-all-btn"
                    >
                      Lihat Semua <FaArrowRight style={{ fontSize: 10 }} />
                    </button>
                  </div>

                  {allPengajuan.length <= 1 ? (
                    <div className="sa-empty-state">
                      <FaHistory className="icon" />
                      <p>Belum ada riwayat pengajuan lainnya.</p>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {allPengajuan.slice(1, 4).map((p) => (
                        <div key={p.id} className="sa-approval-item">
                          <div className="sa-approval-info">
                            <div className="sa-approval-name">
                              Pengajuan T.A {p.tahun_akademik}
                            </div>
                            <div className="sa-approval-meta">
                              <span>{p.items?.length || 0} jenis barang</span>
                              <span>&bull;</span>
                              <strong>Rp {formatRupiah(p.total_nilai)}</strong>
                            </div>
                          </div>
                          <span
                            className={`badge-status status-${p.status}`}
                            style={{ fontSize: 11, padding: "3px 8px" }}
                          >
                            {p.status.toUpperCase()}
                          </span>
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
