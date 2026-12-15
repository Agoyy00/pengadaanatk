import DesktopSidebarToggle from '../../components/DesktopSidebarToggle';
import { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import Swal from "sweetalert2";
import "../../css/layout.css";
import "../../css/tabel.css";
import RoleSwitcher from "../../components/RoleSwitcher";
import SidebarLogo from "../../components/SidebarLogo";
import useSupportUnread from "../../hooks/useSupportUnread";
import {
  FaFilePdf,
  FaSearch
} from "react-icons/fa";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

export default function Approval() {
  const navigate = useNavigate();
  const location = useLocation();
  const { supportUnreadCount } = useSupportUnread("superadmin");

  // State
  const [pengajuanPending, setPengajuanPending] = useState([]);
  const [pengajuanApproved, setPengajuanApproved] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [activeTab, setActiveTab] = useState("all"); // "all" | "pending" | "approved"
  const [searchQuery, setSearchQuery] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);

  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;

  const sidebarMenus = useMemo(() => {
    return [
      { label: "Dashboard Super Admin", to: "/dashboardsuperadmin" },
      { label: "Monitoring Admin & User", to: "/superadmin/monitoring" },
      { label: "Data ATK User", to: "/superadmin/data-atk-user" },
      { label: "Master Data", to: "/superadmin/master-data" },
      { label: "Data Barang", to: "/superadmin/data-barang" },
      { label: "Grafik Belanja", to: "/superadmin/grafik-belanja" },
      { label: "Approval Pengajuan", to: "/approval", active: true },
      { label: "Klaim Barang User", to: "/klaim-barang" },
      { label: "Monitoring Stok Real", to: "/monitoring-stok-real" },
      { label: "Tambah & Kelola User", to: "/tambahuser" },
      { label: "Atur Periode", to: "/periode" },
      { label: "Daftar Barang ATK", to: "/superadmin/daftar-barang" },
      { label: "Stock Opname Barang", to: "/stock-opname" },
      { label: "Support", to: "/support" },
    ];
  }, []);

  useEffect(() => {
    fetchAllData();
  }, []);

  const fetchAllData = async () => {
    try {
      setLoading(true);
      const freshToken = localStorage.getItem("token");

      // Fetch pending pengajuan (diverifikasi_admin)
      const resPending = await fetch(`${API_BASE}/approval?status=diverifikasi_admin`, {
        headers: {
          Authorization: `Bearer ${freshToken}`,
          Accept: "application/json",
        },
      });
      const jsonPending = await resPending.json();
      setPengajuanPending(Array.isArray(jsonPending) ? jsonPending : []);

      // Fetch approved pengajuan (disetujui / approved / selesai)
      const resApproved = await fetch(`${API_BASE}/approval?status=disetujui`, {
        headers: {
          Authorization: `Bearer ${freshToken}`,
          Accept: "application/json",
        },
      });
      const jsonApproved = await resApproved.json();
      setPengajuanApproved(Array.isArray(jsonApproved) ? jsonApproved : []);
    } catch (err) {
      console.error("Gagal memuat pengajuan:", err);
    } finally {
      setLoading(false);
    }
  };

  const getSatuanFromItems = (p) => {
    if (!p.items || p.items.length === 0) return "-";
    const satuans = [
      ...new Set(p.items.map((it) => it.barang?.satuan).filter(Boolean)),
    ];
    return satuans.length > 0 ? satuans.join(", ") : "-";
  };

  const filterList = (list) => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((p) => {
      const pemohon = (p.nama_pemohon || "").toLowerCase();
      const unit = (p.unit || "").toLowerCase();
      const jabatan = (p.jabatan || "").toLowerCase();
      const id = String(p.id);
      const tahun = (p.tahun_akademik || "").toLowerCase();
      return (
        pemohon.includes(q) ||
        unit.includes(q) ||
        jabatan.includes(q) ||
        id.includes(q) ||
        tahun.includes(q)
      );
    });
  };

  const filteredPending = useMemo(() => filterList(pengajuanPending), [pengajuanPending, searchQuery]);
  const filteredApproved = useMemo(() => filterList(pengajuanApproved), [pengajuanApproved, searchQuery]);

  /**
   * Handle Approve by Superadmin
   * Status berubah: diverifikasi_admin -> disetujui
   * Pengajuan berpindah ke tabel 'Riwayat Pengajuan Disetujui'
   */
  const handleApprove = async (pengajuan) => {
    if (!currentUser) {
      alert("User belum login");
      return;
    }

    const result = await Swal.fire({
      title: "Setujui Pengajuan?",
      html: `
        <div style="text-align: left; font-size: 13.5px; color: #334155; line-height: 1.5;">
          <p>Apakah Anda yakin ingin menyetujui pengajuan ini?</p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; margin-top: 10px;">
            <div><strong>ID Pengajuan:</strong> #${pengajuan.id}</div>
            <div><strong>Pemohon:</strong> ${pengajuan.nama_pemohon} (${pengajuan.unit})</div>
            <div><strong>Tahun:</strong> ${pengajuan.tahun_akademik}</div>
            <div><strong>Total Jumlah Diajukan:</strong> ${pengajuan.total_jumlah_diajukan}</div>
          </div>
          <p style="margin-top: 10px; font-size: 12px; color: #64748b;">
            💡 <em>Setelah disetujui, data akan otomatis masuk ke <strong>Riwayat Pengajuan Disetujui</strong> di bawah dan dokumen PDF siap untuk diunduh.</em>
          </p>
        </div>
      `,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#005826",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Ya, Setujui Sekarang",
      cancelButtonText: "Batal",
      width: "500px",
    });

    if (!result.isConfirmed) return;

    try {
      setProcessingId(pengajuan.id);

      const freshToken = localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/approval/${pengajuan.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${freshToken}`,
        },
        body: JSON.stringify({}),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        Swal.fire({
          icon: "error",
          title: "Gagal Approve",
          text: json.message || "Gagal menyetujui pengajuan.",
          confirmButtonColor: "#ef4444",
        });
        return;
      }

      // Hapus dari list pending
      setPengajuanPending((prev) => prev.filter((p) => p.id !== pengajuan.id));

      // Tambahkan ke list approved agar langsung muncul di Riwayat Pengajuan Disetujui
      const newlyApproved = json.pengajuan || {
        ...pengajuan,
        status: "disetujui",
        approved_at: new Date().toISOString(),
      };
      setPengajuanApproved((prev) => [newlyApproved, ...prev]);

      Swal.fire({
        icon: "success",
        title: "Berhasil Disetujui!",
        html: `
          <p>Pengajuan <strong>#${pengajuan.id}</strong> berhasil disetujui.</p>
          <p style="font-size: 13px; color: #166534; font-weight: 600;">
            Data kini berpindah ke tabel "Riwayat Pengajuan Disetujui". Anda dapat langsung mendownload PDF pengajuan sekarang.
          </p>
        `,
        confirmButtonColor: "#005826",
        confirmButtonText: "Mengerti",
        timer: 3000,
      });
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "Kesalahan Jaringan",
        text: "Terjadi kesalahan saat menyetujui pengajuan.",
        confirmButtonColor: "#ef4444",
      });
    } finally {
      setProcessingId(null);
    }
  };

  /**
   * Handle Download PDF Superadmin
   * Endpoint: /api/superadmin/pengajuan/pdf/{id}
   */
  const handleDownloadPdf = async (id) => {
    try {
      setDownloadingId(id);
      const freshToken = localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/superadmin/pengajuan/pdf/${id}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${freshToken}`,
          Accept: "application/pdf",
        },
      });

      if (!res.ok) {
        const text = await res.text();
        console.error("Gagal download PDF:", text);
        Swal.fire({
          icon: "error",
          title: "Gagal Download",
          text: "Gagal mengunduh dokumen PDF pengajuan.",
          confirmButtonColor: "#ef4444",
        });
        return;
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Approval-ATK-${id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: `Dokumen PDF #${id} berhasil diunduh`,
        showConfirmButton: false,
        timer: 2000,
      });
    } catch (err) {
      console.error("Fetch error:", err);
      Swal.fire({
        icon: "error",
        title: "Kesalahan Jaringan",
        text: "Terjadi kesalahan saat mendownload dokumen.",
        confirmButtonColor: "#ef4444",
      });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="layout">
      <DesktopSidebarToggle
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
      />
      {/* SIDEBAR OVERLAY */}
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
          style={{ cursor: "pointer" }}
          onClick={() => {
            localStorage.removeItem("user");
            window.location.href = "/";
          }}
        >
          Log Out
        </div>
      </aside>

      <main className={`main ${!isSidebarOpen ? "expanded" : ""}`}>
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
              <div className="topbar-title">Approval Pengajuan ATK</div>
              <div className="topbar-sub">
                Selamat datang: {currentUser?.name || "Super Admin ATK"}
              </div>
            </div>
          </div>
          <div className="topbar-right">
            <img
              src="/LogoYarsiFull.jpeg"
              alt="Logo Universitas YARSI"
              className="topbar-logo-full"
            />
            <span>Role: </span>
            <RoleSwitcher />
          </div>
        </header>

        <section className="main-content">
          {/* TAB & SEARCH TOOLBAR */}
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
            {/* Tab Filter */}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 16px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  border: activeTab === "all" ? "1px solid #005826" : "1px solid #cbd5e1",
                  background: activeTab === "all" ? "#005826" : "#ffffff",
                  color: activeTab === "all" ? "#ffffff" : "#475569",
                  transition: "all 0.15s ease",
                }}
              >
                Semua Bagian
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("pending")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "8px 16px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  border: activeTab === "pending" ? "1px solid #d97706" : "1px solid #cbd5e1",
                  background: activeTab === "pending" ? "#fef3c7" : "#ffffff",
                  color: activeTab === "pending" ? "#92400e" : "#475569",
                  transition: "all 0.15s ease",
                }}
              >
                Menunggu Persetujuan ({pengajuanPending.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("approved")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "8px 16px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  border: activeTab === "approved" ? "1px solid #16a34a" : "1px solid #cbd5e1",
                  background: activeTab === "approved" ? "#dcfce7" : "#ffffff",
                  color: activeTab === "approved" ? "#166534" : "#475569",
                  transition: "all 0.15s ease",
                }}
              >
                Riwayat Sudah Disetujui ({pengajuanApproved.length})
              </button>
            </div>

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
                minWidth: "min(260px, 100%)",
                flex: "1 1 240px",
                maxWidth: 400,
              }}
            >
              <FaSearch style={{ color: "#94a3b8" }} />
              <input
                type="text"
                placeholder="Cari ID, pemohon, atau unit..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  border: "none",
                  background: "transparent",
                  outline: "none",
                  width: "100%",
                  fontSize: 13,
                }}
              />
            </div>
          </div>

          {/* ================= TABEL 1: PENGAJUAN DIVERIFIKASI ADMIN (MENUNGGU APPROVAL) ================= */}
          {(activeTab === "all" || activeTab === "pending") && (
            <div className="card" style={{ marginBottom: 24 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  marginBottom: 16,
                  paddingBottom: 12,
                  borderBottom: "1px solid #e2e8f0",
                }}
              >
                <div>
                  <div className="card-title" style={{ margin: 0, display: "flex", alignItems: "center" }}>
                    Pengajuan Diverifikasi Admin
                  </div>
                  <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
                    Daftar pengajuan dari admin yang menunggu persetujuan akhir Superadmin
                  </div>
                </div>
                <span
                  style={{
                    background: "#fef3c7",
                    color: "#92400e",
                    fontSize: 12.5,
                    fontWeight: 700,
                    padding: "4px 12px",
                    borderRadius: 20,
                    border: "1px solid #fde68a",
                  }}
                >
                  {filteredPending.length} Menunggu Persetujuan
                </span>
              </div>

              {loading && <p>Sedang memuat data...</p>}

              {!loading && filteredPending.length === 0 && (
                <div style={{ textAlign: "center", padding: "40px 20px", color: "#64748b" }}>
                  <div style={{ fontSize: 36, marginBottom: 8 }}>✅</div>
                  <div style={{ fontWeight: 600 }}>Tidak ada pengajuan yang menunggu persetujuan.</div>
                </div>
              )}

              {!loading && filteredPending.length > 0 && (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Pemohon</th>
                        <th>Unit</th>
                        <th>Jabatan</th>
                        <th>Tahun</th>
                        <th>Total Jumlah</th>
                        <th>Satuan</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPending.map((p) => (
                        <tr key={p.id}>
                          <td style={{ fontWeight: 700, color: "#0f172a" }}>#{p.id}</td>
                          <td style={{ fontWeight: 600 }}>{p.nama_pemohon}</td>
                          <td>{p.unit}</td>
                          <td>{p.jabatan}</td>
                          <td>{p.tahun_akademik}</td>
                          <td style={{ fontWeight: 700 }}>{p.total_jumlah_diajukan}</td>
                          <td>{getSatuanFromItems(p)}</td>
                          <td>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "4px 10px",
                                borderRadius: "6px",
                                fontSize: "12px",
                                fontWeight: 600,
                                backgroundColor: "#fef3c7",
                                color: "#92400e",
                                border: "1px solid #fde68a",
                              }}
                            >
                              Menunggu Approval
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              onClick={() => handleApprove(p)}
                              disabled={processingId === p.id}
                              style={{
                                backgroundColor:
                                  processingId === p.id ? "#9ca3af" : "#16a34a",
                                color: "#ffffff",
                                border: "none",
                                padding: "8px 18px",
                                fontSize: "13px",
                                fontWeight: 700,
                                borderRadius: "6px",
                                cursor:
                                  processingId === p.id
                                    ? "not-allowed"
                                    : "pointer",
                                opacity: processingId === p.id ? 0.7 : 1,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                boxShadow: "0 2px 4px rgba(22, 163, 74, 0.25)",
                              }}
                            >
                              {processingId === p.id ? (
                                "Memproses..."
                              ) : (
                                "Setujui"
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================= TABEL 2: RIWAYAT PENGAJUAN DISETUJUI (TASK 1.1 & 1.2) ================= */}
          {(activeTab === "all" || activeTab === "approved") && (
            <div className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  marginBottom: 16,
                  paddingBottom: 12,
                  borderBottom: "1px solid #e2e8f0",
                }}
              >
                <div>
                  <div className="card-title" style={{ margin: 0, display: "flex", alignItems: "center", color: "#005826" }}>
                    Riwayat Pengajuan Disetujui
                  </div>
                  <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
                    Daftar pengajuan yang telah disetujui oleh Superadmin dan dokumen PDF resmi siap diunduh
                  </div>
                </div>
                <span
                  style={{
                    background: "#dcfce7",
                    color: "#166534",
                    fontSize: 12.5,
                    fontWeight: 700,
                    padding: "4px 12px",
                    borderRadius: 20,
                    border: "1px solid #bbf7d0",
                  }}
                >
                  {filteredApproved.length} Sudah Disetujui
                </span>
              </div>

              {loading && <p>Sedang memuat data riwayat...</p>}

              {!loading && filteredApproved.length === 0 && (
                <div style={{ textAlign: "center", padding: "40px 20px", color: "#64748b" }}>
                  <div style={{ fontSize: 36, marginBottom: 8 }}>📄</div>
                  <div style={{ fontWeight: 600 }}>Belum ada riwayat pengajuan yang disetujui.</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>
                    Pengajuan yang Anda setujui akan muncul di sini beserta tombol unduh berkas PDF.
                  </div>
                </div>
              )}

              {!loading && filteredApproved.length > 0 && (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Pemohon</th>
                        <th>Unit</th>
                        <th>Jabatan</th>
                        <th>Tahun</th>
                        <th>Total Jumlah</th>
                        <th>Satuan</th>
                        <th>Status</th>
                        <th>Dokumen PDF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredApproved.map((p) => {
                        const isDownloading = downloadingId === p.id;
                        const isSelesai = String(p.status).toLowerCase() === "selesai";

                        return (
                          <tr key={p.id}>
                            <td style={{ fontWeight: 700, color: "#0f172a" }}>#{p.id}</td>
                            <td style={{ fontWeight: 600 }}>{p.nama_pemohon}</td>
                            <td>{p.unit}</td>
                            <td>{p.jabatan}</td>
                            <td>{p.tahun_akademik}</td>
                            <td style={{ fontWeight: 700 }}>{p.total_jumlah_diajukan}</td>
                            <td>{getSatuanFromItems(p)}</td>
                            <td>
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "4px 10px",
                                  borderRadius: "6px",
                                  fontSize: "12px",
                                  fontWeight: 600,
                                  backgroundColor: isSelesai ? "#ecfdf5" : "#dcfce7",
                                  color: isSelesai ? "#047857" : "#166534",
                                  border: isSelesai ? "1px solid #6ee7b7" : "1px solid #bbf7d0",
                                }}
                              >
                                {isSelesai ? "✓ Selesai Diklaim" : "✓ Disetujui Superadmin"}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                onClick={() => handleDownloadPdf(p.id)}
                                disabled={isDownloading}
                                style={{
                                  backgroundColor: "#005826",
                                  color: "#ffffff",
                                  border: "none",
                                  padding: "7px 14px",
                                  fontSize: "13px",
                                  fontWeight: 600,
                                  borderRadius: "6px",
                                  cursor: isDownloading ? "not-allowed" : "pointer",
                                  opacity: isDownloading ? 0.7 : 1,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  boxShadow: "0 2px 4px rgba(0, 88, 38, 0.2)",
                                }}
                                title="Unduh Berkas PDF Pengajuan Resmi"
                              >
                                <FaFilePdf />
                                {isDownloading ? "Mengunduh..." : "Download PDF"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}