// src/App.jsx
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "./App.css";

import yarsi from "./gambar/yarsi.png";
import DetailVerifikasi from "./components/DetailVerifikasi";

import Login from "./components/Login";
import Navbar from "./components/Navbar";
import Import from "./components/ImportExcelBarang";

import Pengajuan from "./pages/User/Pengajuan";
import DashboardUser from "./pages/User/DashboardUser";
import Riwayat from "./pages/User/Riwayat";


import DashboardAdmin from "./pages/Admin/DashboardAdmin";
import Verifikasi from "./pages/Admin/Verifikasi";
import KelolaBarangATK from "./pages/Admin/KelolaBarangATK";
import GrafikUsulanBarang from "./pages/Admin/GrafikUsulanBarang";
import KlaimBarang from "./pages/Admin/KlaimBarang";

import Periode from "./pages/Superadmin/Periode";
import DashboardSuperAdmin from "./pages/Superadmin/DashboardSuperAdmin";
import Approval from "./pages/Superadmin/Approval";
import TambahUser from "./pages/Superadmin/TambahUser";
import DaftarBarangATKSuperAdmin from "./pages/Superadmin/DaftarBarangATKSuperAdmin";
import GrafikBelanjaSuperAdmin from "./pages/Superadmin/GrafikBelanjaSuperAdmin";
import MonitoringAdmin from "./pages/Superadmin/MonitoringAdmin";
import MonitoringUser from "./pages/Superadmin/MonitoringUser";
import MonitoringAdminUser from "./pages/Superadmin/MonitoringAdminUser";
import GrafikBarangSuperAdmin from "./pages/Superadmin/GrafikBarangSuperAdmin";
import DataBarangSuperAdmin from "./pages/Superadmin/DataBarangSuperAdmin";
import MonitoringDataAtkUser from "./pages/Superadmin/MonitoringDataAtkUser";
import DataAtkUser from "./pages/User/DataAtkUser";
import StockOpname from "./pages/StockOpname";
import TemplateDokumen from "./pages/TemplateDokumen";
import Support from "./pages/Support/Support";
import AdminSupport from "./pages/Admin/AdminSupport";
import SupportRouter from "./pages/Support/SupportRouter";
import OpenTicket from "./pages/Support/OpenTicket";
import TicketDetail from "./pages/Support/TicketDetail";
import UserSupport from "./pages/User/UserSupport";
import MasterData from "./pages/Superadmin/MasterData";
import MonitoringStokReal from "./pages/MonitoringStokReal";
import Swal from "sweetalert2";
import { initSession, getAuthToken, getCurrentUser, clearAuthStorage } from "./utils/auth";
import useInactivityTimer from "./hooks/useInactivityTimer";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

// ✅ Normalisasi role: "Super Admin" / "super_admin" -> "superadmin"
const normalizeRole = (role) =>
  String(role || "")
    .toLowerCase()
    .replace(/[\s_]+/g, "");

function RequireAuth({ children, allowRoles = [] }) {
  // Cek higienitas sesi (misal tab/browser baru dibuka kembali tanpa 'Ingat Saya')
  initSession();

  const token = getAuthToken();
  const storedUser = getCurrentUser();
  const [user, setUser] = useState(storedUser);

  useEffect(() => {
    if (!token) return;

    // Verifikasi validitas token dan sinkronisasi role aktual dari backend
    fetch(`${API_BASE}/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    })
      .then((res) => {
        if (!res.ok) {
          clearAuthStorage();
          window.location.href = "/";
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.user) {
          const isSuper = data.user.role === "superadmin" || data.user.role_id === 1 || String(data.user.email || "").startsWith("superadmin");
          const activeSimulated = isSuper ? (localStorage.getItem("simulated_role") || null) : null;
          const mergedUser = {
            ...data.user,
            baseRole: isSuper ? "superadmin" : (data.user.role || "user"),
            role: (activeSimulated && isSuper) ? activeSimulated : data.user.role,
            simulatedRole: isSuper ? activeSimulated : null,
          };
          setUser(mergedUser);
          localStorage.setItem("user", JSON.stringify(mergedUser));
          if (sessionStorage.getItem("session_active") === "true") {
            sessionStorage.setItem("user", JSON.stringify(mergedUser));
          }
        }
      })
      .catch((err) => {
        console.warn("Gagal validasi sesi dengan server:", err);
      });
  }, [token]);

  if (!token || !user) return <Navigate to="/" replace />;

  const role = normalizeRole(user.role);
  const baseRole = normalizeRole(user.baseRole || (user.role_id === 1 ? "superadmin" : user.role));
  const allow = allowRoles.map(normalizeRole);

  // ✅ Superadmin selalu diizinkan mengakses semua halaman & fitur di seluruh aplikasi!
  if (baseRole === "superadmin" || role === "superadmin") return children;

  if (allow.length > 0 && !allow.includes(role)) {
    if (role === "admin") return <Navigate to="/dashboardadmin" replace />;
    return <Navigate to="/dashboarduser" replace />;
  }

  return children;
}

function App() {
  useInactivityTimer();

  const [showLogin, setShowLogin] = useState(false);

  // 👉 Informasi periode untuk login (tidak auto-hide)
  const [periodeInfo, setPeriodeInfo] = useState("");
  const [periodeType, setPeriodeType] = useState("none");

  // 👉 Multi Toast List (menumpuk ke atas di pojok kanan bawah)
  const [toastsList, setToastsList] = useState([]);

  useEffect(() => {
    initSession();

    // Notifikasi jika user baru saja dikeluarkan karena tidak aktif 3 jam
    const reason = sessionStorage.getItem("logout_reason");
    if (reason === "inactivity") {
      sessionStorage.removeItem("logout_reason");
      Swal.fire({
        icon: "warning",
        title: "Sesi Berakhir",
        text: "Anda telah otomatis dikeluarkan dari sistem karena tidak ada aktivitas selama 3 jam.",
        confirmButtonColor: "#005826",
      });
    }
  }, []);

  // ===================================================
  // 🔹 Ambil informasi periode dari backend (Pengajuan & Stock Opname)
  // ===================================================
  useEffect(() => {
    async function loadPeriodeToasts() {
      try {
        const token = localStorage.getItem("token");
        const headers = token ? { "Authorization": `Bearer ${token}` } : {};

        const [resPengajuan, resStockOpname] = await Promise.all([
          fetch(`${API_BASE}/periode/active?jenis=pengajuan`, { headers }),
          fetch(`${API_BASE}/periode/active?jenis=stock_opname`, { headers })
        ]);

        const dataPengajuan = await resPengajuan.json();
        const dataStockOpname = await resStockOpname.json();

        const formatShortDateTime = (d) => {
          if (!d || isNaN(d.getTime())) return "";
          const dateStr = d.toLocaleDateString("id-ID", {
            day: "numeric",
            month: "long",
            year: "numeric",
          });
          const hours = String(d.getHours()).padStart(2, "0");
          const minutes = String(d.getMinutes()).padStart(2, "0");
          return `${dateStr}, pukul ${hours}:${minutes} WIB`;
        };

        const buildToast = (data, defaultKey) => {
          if (!data || !data.periode) return null;
          const p = data.periode;
          const mulai = new Date(p.mulai);
          const selesai = new Date(p.selesai);
          const now = new Date();

          const strMulai = formatShortDateTime(mulai);
          const strSelesai = formatShortDateTime(selesai);

          const jenisLabel = p.jenis_periode || (defaultKey === "pengajuan" ? "Periode Pengajuan" : "Periode Stock Opname");

          let type = "none";
          let msg = "";

          if (now < mulai) {
            type = "upcoming";
            msg = `Periode ${p.tahun_akademik} (${jenisLabel}) akan dibuka pada ${strMulai} dan ditutup pada ${strSelesai}.`;
          } else if (now >= mulai && now <= selesai && data.is_open) {
            type = "open";
            msg = `Periode ${p.tahun_akademik} (${jenisLabel}) sedang DIBUKA hingga ${strSelesai}.`;
          } else {
            type = "closed";
            msg = `Periode ${p.tahun_akademik} (${jenisLabel}) sudah DITUTUP pada ${strSelesai}.`;
          }

          return {
            id: defaultKey,
            title: `Informasi ${jenisLabel}`,
            text: msg,
            type: type,
          };
        };

        const tPengajuan = buildToast(dataPengajuan, "pengajuan");
        const tStockOpname = buildToast(dataStockOpname, "stock_opname");

        const list = [];
        if (tPengajuan) list.push(tPengajuan);
        if (tStockOpname) list.push(tStockOpname);

        setToastsList(list);

        if (tPengajuan) {
          setPeriodeInfo(tPengajuan.text);
          setPeriodeType(tPengajuan.type);
        } else if (tStockOpname) {
          setPeriodeInfo(tStockOpname.text);
          setPeriodeType(tStockOpname.type);
        }
      } catch (err) {
        console.error("Gagal mengambil periode toasts:", err);
      }
    }

    loadPeriodeToasts();
  }, []);

  // ===================================================
  // 🔹 Toast Auto-hide (10 detik)
  // ===================================================
  useEffect(() => {
    if (toastsList.length === 0) return;

    const timer = setTimeout(() => {
      setToastsList([]);
    }, 10000);

    return () => clearTimeout(timer);
  }, [toastsList]);

  const renderFormattedToastText = (text) => {
    if (!text) return null;
    const parts = text.split(/(DIBUKA|DITUTUP|AKAN DIBUKA)/g);
    return parts.map((part, i) =>
      part === "DIBUKA" || part === "DITUTUP" || part === "AKAN DIBUKA" ? (
        <strong key={i} style={{ fontWeight: 800 }}>{part}</strong>
      ) : (
        part
      )
    );
  };

  return (
    <BrowserRouter>
      {/* TOAST CONTAINER DI POJOK KANAN BAWAH (MENUMPUK KE ATAS) */}
      {toastsList.length > 0 && (
        <div className="periode-toast-container">
          {toastsList.map((t) => (
            <div key={t.id} className={`periode-toast ${t.type}`}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div className="periode-toast-title">{t.title}</div>
                <button
                  type="button"
                  onClick={() => setToastsList((prev) => prev.filter((item) => item.id !== t.id))}
                  style={{
                    border: "none",
                    background: "#fee2e2",
                    borderRadius: "50%",
                    width: "22px",
                    height: "22px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    fontSize: "15px",
                    fontWeight: "bold",
                    color: "#dc2626",
                    padding: 0,
                    marginLeft: 10,
                    lineHeight: 1,
                    transition: "all 0.15s ease",
                    flexShrink: 0,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "#ef4444";
                    e.currentTarget.style.color = "#ffffff";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "#fee2e2";
                    e.currentTarget.style.color = "#dc2626";
                  }}
                  title="Tutup Notifikasi"
                >
                  &times;
                </button>
              </div>
              <div className="periode-toast-text">{renderFormattedToastText(t.text)}</div>
            </div>
          ))}
        </div>
      )}

      <Routes>
        {/* LANDING PAGE */}
        <Route
          path="/"
          element={
            <>
              <Navbar onLoginClick={() => setShowLogin(true)} />

              <div
                className="landing"
                style={{
                  backgroundImage: `url(${yarsi})`,
                }}
              >
                <div className="landing-overlay">
                  <div className="landing-content glass floating">
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        position: "relative",
                        padding: "6px",
                        marginTop: "24px",
                        marginBottom: "0px",
                      }}
                    >
                      {/* Ambient Radial Spotlight Halo */}
                      <div
                        style={{
                          position: "absolute",
                          inset: "-8px",
                          background: "radial-gradient(ellipse at center, rgba(255, 255, 255, 0.36) 0%, rgba(255, 255, 255, 0.12) 50%, transparent 100%)",
                          filter: "blur(15px)",
                          borderRadius: "999px",
                          pointerEvents: "none",
                        }}
                      />

                      {/* Glass Capsule Badge */}
                      <div
                        style={{
                          position: "relative",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          background: "linear-gradient(135deg, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0.07) 100%)",
                          backdropFilter: "blur(20px) saturate(160%)",
                          WebkitBackdropFilter: "blur(20px) saturate(160%)",
                          padding: "12px 32px",
                          borderRadius: "999px",
                          border: "1px solid rgba(255, 255, 255, 0.26)",
                          boxShadow: "0 8px 22px rgba(0, 0, 0, 0.19), inset 0 1px 0 rgba(255, 255, 255, 0.48)",
                        }}
                      >
                        <img
                          src="/LogoYarsiFull.png"
                          alt="Logo Universitas YARSI"
                          style={{
                            height: "60px",
                            width: "auto",
                            objectFit: "contain",
                            display: "block",
                            filter: "drop-shadow(0 2px 8px rgba(0, 0, 0, 0.2))",
                          }}
                        />
                      </div>
                    </div>
                    <h1>Sistem Pengelolaan ATK</h1>
                    <p>Universitas YARSI</p>
                    <span>
                      Pengajuan alat tulis kantor terintegrasi, transparan, dan efisien
                    </span>
                    <div className="landing-divider"></div>
                    <button className="landing-btn" onClick={() => setShowLogin(true)}> Login </button>
                  </div>
                </div>
              </div>
              {showLogin && (
                <Login
                  onClose={() => setShowLogin(false)}
                  periodeInfo={periodeInfo}
                  periodeType={periodeType}
                />
              )}
            </>
          }
        />

        {/* =========================
            USER ROUTES
        ========================= */}
        <Route
          path="/dashboarduser"
          element={
            <RequireAuth allowRoles={["user"]}>
              <DashboardUser />
            </RequireAuth>
          }
        />
        <Route
          path="/pengajuan"
          element={
            <RequireAuth allowRoles={["user"]}>
              <Pengajuan />
            </RequireAuth>
          }
        />
        <Route
          path="/riwayat"
          element={
            <RequireAuth allowRoles={["user"]}>
              <Riwayat />
            </RequireAuth>
          }
        />
        <Route
          path="/data-atk"
          element={
            <RequireAuth allowRoles={["user"]}>
              <DataAtkUser />
            </RequireAuth>
          }
        />

        {/* =========================
            ADMIN ROUTES
        ========================= */}
        <Route
          path="/dashboardadmin"
          element={
            <RequireAuth allowRoles={["admin"]}>
              <DashboardAdmin />
            </RequireAuth>
          }
        />
        <Route
          path="/verifikasi"
          element={
            <RequireAuth allowRoles={["admin", "superadmin"]}>
              <Verifikasi />
            </RequireAuth>
          }
        />
        <Route
          path="/klaim-barang"
          element={
            <RequireAuth allowRoles={["admin", "superadmin"]}>
              <KlaimBarang />
            </RequireAuth>
          }
        />
        <Route
          path="/grafik-usulan-barang"
          element={
            <RequireAuth allowRoles={["admin"]}>
              <GrafikUsulanBarang />
            </RequireAuth>
          }
        />

        {/* =========================
            SUPER ADMIN ROUTES
        ========================= */}
        <Route
          path="/approval"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <Approval />
            </RequireAuth>
          }
        />
        <Route
          path="/periode"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <Periode />
            </RequireAuth>
          }
        />
        <Route
          path="/tambahuser"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <TambahUser />
            </RequireAuth>
          }
        />

        <Route
          path="/superadmin/monitoring"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <MonitoringAdminUser />
            </RequireAuth>
          }
        />
        <Route
          path="/superadmin/monitoring-admin"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <MonitoringAdmin />
            </RequireAuth>
          }
        />
        <Route
          path="/superadmin/monitoring-user"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <MonitoringUser />
            </RequireAuth>
          }
        />
        <Route
          path="/superadmin/data-atk-user"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <MonitoringDataAtkUser />
            </RequireAuth>
          }
        />
        <Route
          path="/superadmin/data-barang"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <DataBarangSuperAdmin />
            </RequireAuth>
          }
        />
        <Route
          path="/superadmin/grafik-barang"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <GrafikBarangSuperAdmin />
            </RequireAuth>
          }
        />
        <Route
          path="/superadmin/daftar-barang"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <DaftarBarangATKSuperAdmin />
            </RequireAuth>
          }
        />
        <Route
          path="/superadmin/grafik-belanja"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <GrafikBelanjaSuperAdmin />
            </RequireAuth>
          }
        />

        {/* ✅ ROUTE BARU: Kelola Barang ATK */}
        <Route
          path="/kelola-barang"
          element={
            <RequireAuth allowRoles={["admin"]}>
              <KelolaBarangATK />
            </RequireAuth>
          }
        />

        <Route
          path="/dashboardsuperadmin"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <DashboardSuperAdmin />
            </RequireAuth>
          }
        />

        <Route
          path="/superadmin/master-data"
          element={
            <RequireAuth allowRoles={["superadmin"]}>
              <MasterData />
            </RequireAuth>
          }
        />

        <Route
          path="/verifikasi/:id"
          element={
            <RequireAuth allowRoles={["admin", "superadmin"]}>
              <DetailVerifikasi />
            </RequireAuth>
          }
        />

        {/* ✅ ROUTES BARU: Stock Opname, Monitoring Stok Real & Template Dokumen */}
        <Route
          path="/monitoring-stok-real"
          element={
            <RequireAuth allowRoles={["admin", "superadmin"]}>
              <MonitoringStokReal />
            </RequireAuth>
          }
        />
        <Route
          path="/stock-opname"
          element={
            <RequireAuth allowRoles={["user", "admin", "superadmin"]}>
              <StockOpname />
            </RequireAuth>
          }
        />
        <Route
          path="/template-dokumen"
          element={
            <RequireAuth allowRoles={["user", "admin", "superadmin"]}>
              <TemplateDokumen />
            </RequireAuth>
          }
        />

        {/* ✅ ROUTES BARU: Support Ticket */}
        <Route
          path="/support"
          element={
            <RequireAuth allowRoles={["user", "admin", "superadmin"]}>
              <SupportRouter />
            </RequireAuth>
          }
        />
        <Route
          path="/support/open-ticket"
          element={
            <RequireAuth allowRoles={["user", "admin", "superadmin"]}>
              <OpenTicket />
            </RequireAuth>
          }
        />
        <Route
          path="/support/:id"
          element={
            <RequireAuth allowRoles={["user", "admin", "superadmin"]}>
              <TicketDetail />
            </RequireAuth>
          }
        />

        {/* ✅ ROUTES BARU: Support Ticket (Pengumuman now inside Support tabs) */}

        {/* fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
