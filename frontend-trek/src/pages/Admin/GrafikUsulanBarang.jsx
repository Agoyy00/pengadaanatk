import DesktopSidebarToggle from '../../components/DesktopSidebarToggle';
import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import RoleSwitcher from "../../components/RoleSwitcher";
import {

  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  LabelList,
  ResponsiveContainer,
} from "recharts";
import "../../css/layout.css";


const API_BASE = import.meta.env.VITE_API_BASE;

import SidebarLogo from "../../components/SidebarLogo";
import useSupportUnread from "../../hooks/useSupportUnread";

export default function GrafikUsulanBarangPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const token = localStorage.getItem("token");
  const { supportUnreadCount } = useSupportUnread("admin");

  // =========================
  // Grafik Data
  // =========================
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}/barang-usulan/statistik`, {
      headers: {
        "Authorization": `Bearer ${token}`,
      },
    })
      .then((res) => res.json())
      .then((resData) => {
        setData(resData);
      })
      .catch((err) => {
        console.error("Gagal ambil data grafik:", err);
      })
      .finally(() => setLoading(false));
  }, []);

  // =========================
  // Sidebar & Topbar
  // =========================
  const sidebarMenus = [
    { label: "Dashboard Admin", to: "/dashboardadmin", active: false },
    { label: "Verifikasi Pengajuan", to: "/verifikasi", active: false },
    { label: "Klaim Barang User", to: "/klaim-barang", active: false },
    { label: "Monitoring Stok Real", to: "/monitoring-stok-real", active: false },
    { label: "Kelola Barang ATK", to: "/kelola-barang", active: false },
    { label: "Grafik Usulan Barang", to: "/grafik-usulan-barang", active: true },
    { label: "Stock Opname Barang", to: "/stock-opname", active: false },
    { label: "Support", to: "/support", active: false },
  ];

  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const formatRole = (role) => {
    if (!role) return "-";
    return role
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  };

  
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);

  return (
    <div className="layout">
      <DesktopSidebarToggle isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />
      {/* ================= SIDEBAR ================= */}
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
            const isActive = location.pathname === m.to || m.active;
            const isSupport = m.label === "Support";
            return (
              <div
                key={m.label}
                className={`menu-item ${isActive ? "active" : ""}`}
                style={{ cursor: isActive ? "default" : "pointer" }}
                onClick={() => !isActive && navigate(m.to)}
              >
                {m.label}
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
            window.location.href = "/";
          }}
          style={{ cursor: "pointer" }}
        >
          Log Out
        </div>
      </aside>

      {/* ================= MAIN ================= */}
      <main className={`main ${!isSidebarOpen ? 'expanded' : ''}`}>
        {/* ================= TOPBAR ================= */}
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
            <div className="topbar-title">Grafik Usulan Barang ATK</div>
            <div className="topbar-sub">
              Selamat datang: {user?.name || "Super Admin"}
            </div>
          </div>
          </div>
          <div className="topbar-right">
            <img src="/LogoYarsiFull.jpeg" alt="Logo Universitas YARSI" className="topbar-logo-full" />
            <span>Role: </span>
            <RoleSwitcher />
          </div>
        </header>

        {/* ================= MAIN CONTENT ================= */}
        <section className="main-content">
          <div className="card" style={{ height: 500 }}>
            <h3 style={{ marginBottom: 16 }}>Grafik Usulan Barang ATK</h3>

            {loading ? (
              <p>Memuat grafik...</p>
            ) : data.length === 0 ? (
              <p>Belum ada data untuk ditampilkan.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data}
                  margin={{ top: 20, right: 30, left: 20, bottom: 50 }}
                >
                  <defs>
                    <linearGradient id="colorBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.8} />
                      <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.2} />
                    </linearGradient>
                  </defs>

                  <XAxis
                    dataKey="nama_barang"
                    angle={-30}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis allowDecimals={false} />
                  <Tooltip
                    formatter={(value) => [`${value}`, "Jumlah"]}
                    cursor={{ fill: "rgba(0,0,0,0.1)" }}
                  />
                  <Bar dataKey="total" fill="url(#colorBar)">
                    <LabelList dataKey="total" position="top" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}