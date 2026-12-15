import DesktopSidebarToggle from '../../components/DesktopSidebarToggle';
import React, { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../../css/layout.css";
import RoleSwitcher from "../../components/RoleSwitcher";
import Swal from "sweetalert2";
import api from "../../api";

const API_BASE = import.meta.env.VITE_API_BASE;

import SidebarLogo from "../../components/SidebarLogo";
import useSupportUnread from "../../hooks/useSupportUnread";

export default function Periode() {
  const token = localStorage.getItem("token");
  const navigate = useNavigate();
  const location = useLocation();
  const { supportUnreadCount } = useSupportUnread("superadmin");

  const [activeTab, setActiveTab] = useState("pengajuan"); // "pengajuan" | "stock_opname"

  // State Periode Pengajuan
  const [tahunAkademik, setTahunAkademik] = useState(getTahunAkademikOtomatis());
  const [mulai, setMulai] = useState("");
  const [selesai, setSelesai] = useState("");
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [activePeriodeId, setActivePeriodeId] = useState(null);
  const [periodes, setPeriodes] = useState([]);
  const [loading, setLoading] = useState(false);

  // State Periode Stock Opname
  const [soSubPeriode, setSoSubPeriode] = useState("Periode 1");
  const [soTahunAkademik, setSoTahunAkademik] = useState(getTahunAkademikOtomatis());
  const [soMulai, setSoMulai] = useState("");
  const [soSelesai, setSoSelesai] = useState("");
  const [soMessage, setSoMessage] = useState("");
  const [soErrorMsg, setSoErrorMsg] = useState("");

  // State Edit & Perpanjang Periode Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingPeriode, setEditingPeriode] = useState(null);
  const [editTahunAkademik, setEditTahunAkademik] = useState("");
  const [editJenisPeriode, setEditJenisPeriode] = useState("Periode Pengajuan");
  const [editMulai, setEditMulai] = useState("");
  const [editSelesai, setEditSelesai] = useState("");
  const [editErrorMsg, setEditErrorMsg] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);

  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;

  const formatRole = (role) => {
    if (!role) return "-";

    return role
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const daftarTahunAkademik = useMemo(() => {
    const baseYear = new Date().getFullYear();
    return [
      `${baseYear - 1}/${baseYear}`,
      `${baseYear}/${baseYear + 1}`,
      `${baseYear + 1}/${baseYear + 2}`,
    ];
  }, []);

  function getTahunAkademikOtomatis() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1; // 1-12

    // Jika bulan >= Juli, tahun akademik baru
    if (month >= 7) {
      return `${year}/${year + 1}`;
    } else {
      return `${year - 1}/${year}`;
    }
  }

  // Load periode aktif dan daftar semua periode
  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Ambil periode aktif
      const resActive = await api.get('/periode/active');
      const dataActive = resActive.data;

      if (dataActive.periode) {
        const p = dataActive.periode;
        setActivePeriodeId(p.id);
        setTahunAkademik(p.tahun_akademik || getTahunAkademikOtomatis());
        setMulai(p.mulai?.slice(0, 16) || "");
        setSelesai(p.selesai?.slice(0, 16) || "");
      }

      // 2. Ambil daftar semua periode untuk Super Admin
      const resAll = await api.get('/periode');
      const dataAll = resAll.data;
      if (Array.isArray(dataAll.data)) {
        setPeriodes(dataAll.data);
      } else if (Array.isArray(dataAll)) {
        setPeriodes(dataAll);
      }
    } catch (err) {
      console.error("Gagal load periode:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  async function handleSimpan(e) {
    e.preventDefault();
    setMessage("");
    setErrorMsg("");
    const freshToken = localStorage.getItem("token");

    if (!mulai || !selesai) {
      setErrorMsg("Tanggal mulai dan selesai wajib diisi.");
      return;
    }

    const payload = {
      tahun_akademik: tahunAkademik,
      jenis_periode: "Periode Pengajuan",
      mulai,
      selesai,
    };

    try {
      const res = await api.post('/periode', payload);
      const data = res.data;

      if (!data.success) {
        console.error("Gagal simpan periode:", data);
        setErrorMsg(data.message || "Terjadi kesalahan saat menyimpan periode.");
        return;
      }

      setActivePeriodeId(data.periode.id);
      setMessage(
        `Periode ${data.periode.tahun_akademik} berhasil disimpan.`
      );
      loadData();
    } catch (err) {
      console.error("Error simpan periode:", err);
      if (err.response?.data?.errors) {
        const firstError = Object.values(err.response.data.errors)[0][0];
        setErrorMsg(firstError);
      } else {
        setErrorMsg(err.response?.data?.message || "Terjadi kesalahan saat menyimpan periode.");
      }
    }
  }

  async function handleSimpanStockOpname(e) {
    e.preventDefault();
    setSoMessage("");
    setSoErrorMsg("");

    if (!soMulai || !soSelesai) {
      setSoErrorMsg("Mulai pencatatan dan batas akhir pencatatan wajib diisi.");
      return;
    }

    const payload = {
      tahun_akademik: soTahunAkademik,
      jenis_periode: `Stock Opname - ${soSubPeriode}`,
      mulai: soMulai,
      selesai: soSelesai,
    };

    try {
      const res = await api.post('/periode', payload);
      const data = res.data;

      if (!data.success) {
        setSoErrorMsg(data.message || "Terjadi kesalahan saat menyimpan periode Stock Opname.");
        return;
      }

      setSoMessage(`Periode ${data.periode.jenis_periode || "Stock Opname"} (${data.periode.tahun_akademik}) berhasil disimpan.`);
      loadData();
    } catch (err) {
      console.error("Error simpan Stock Opname:", err);
      if (err.response?.data?.errors) {
        const firstError = Object.values(err.response.data.errors)[0][0];
        setSoErrorMsg(firstError);
      } else {
        setSoErrorMsg(err.response?.data?.message || "Terjadi kesalahan saat menyimpan periode Stock Opname.");
      }
    }
  }

  // Helper untuk format string tanggal ke format datetime-local (YYYY-MM-DDTHH:mm)
  function formatForDateTimeLocal(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) {
      return String(dateStr).slice(0, 16);
    }
    const pad = (n) => String(n).padStart(2, "0");
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  // Buka Modal Edit dengan data terisi (pre-filled)
  const handleOpenEditModal = (p) => {
    setEditingPeriode(p);
    setEditTahunAkademik(p.tahun_akademik || "");
    setEditJenisPeriode(p.jenis_periode || "Periode Pengajuan");
    setEditMulai(formatForDateTimeLocal(p.mulai));
    setEditSelesai(formatForDateTimeLocal(p.selesai));
    setEditErrorMsg("");
    setEditModalOpen(true);
  };

  const handleCloseEditModal = () => {
    if (editSubmitting) return;
    setEditModalOpen(false);
    setEditingPeriode(null);
    setEditErrorMsg("");
  };

  // Simpan perubahan / perpanjangan periode (query UPDATE ke DB berdasarkan ID)
  const handleSaveEditPeriode = async (e) => {
    e.preventDefault();
    setEditErrorMsg("");

    if (!editTahunAkademik.trim()) {
      setEditErrorMsg("Nama / Tahun Akademik periode wajib diisi.");
      return;
    }
    if (!editMulai) {
      setEditErrorMsg("Tanggal mulai periode wajib diisi.");
      return;
    }
    if (!editSelesai) {
      setEditErrorMsg("Tanggal berakhir / deadline wajib diisi.");
      return;
    }

    const dMulai = new Date(editMulai);
    const dSelesai = new Date(editSelesai);
    if (dSelesai < dMulai) {
      setEditErrorMsg("Tanggal Akhir tidak boleh lebih awal dari Tanggal Mulai.");
      return;
    }

    setEditSubmitting(true);

    try {
      const payload = {
        tahun_akademik: editTahunAkademik.trim(),
        jenis_periode: editJenisPeriode,
        mulai: editMulai,
        selesai: editSelesai,
      };

      const res = await api.put(`/periode/${editingPeriode.id}`, payload);
      const data = res.data;

      if (!data.success) {
        setEditErrorMsg(data.message || "Gagal memperbarui periode.");
        return;
      }

      Swal.fire({
        icon: "success",
        title: "Berhasil Diperbarui",
        text: data.message || "Periode berhasil diperbarui.",
        timer: 2200,
        showConfirmButton: false,
      });

      handleCloseEditModal();
      loadData();
    } catch (err) {
      console.error("Gagal update periode:", err);
      if (err.response?.data?.errors) {
        const firstError = Object.values(err.response.data.errors)[0][0];
        setEditErrorMsg(firstError);
      } else {
        setEditErrorMsg(err.response?.data?.message || "Terjadi kesalahan jaringan atau koneksi terputus.");
      }
    } finally {
      setEditSubmitting(false);
    }
  };

  async function handleHapusPeriode(id) {
    const result = await Swal.fire({
      title: "Hapus Periode?",
      text: "Periode ini akan dihapus dari sistem. Lanjutkan?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    setMessage("");
    setErrorMsg("");

    try {
      const res = await api.delete(`/periode/${id}`);
      const data = res.data;

      if (!data.success) {
        console.error("Gagal hapus periode:", data);
        Swal.fire("Error", data.message || "Terjadi kesalahan saat menghapus periode.", "error");
        return;
      }

      Swal.fire({
        icon: "success",
        title: "Terhapus",
        text: "Periode berhasil dihapus.",
        timer: 1800,
        showConfirmButton: false,
      });

      if (id === activePeriodeId) {
        setActivePeriodeId(null);
        setMulai("");
        setSelesai("");
      }
      loadData();
    } catch (err) {
      console.error("Error hapus periode:", err);
      Swal.fire("Error", err.response?.data?.message || "Terjadi kesalahan jaringan saat menghapus periode.", "error");
    }
  }

  const sidebarMenus = useMemo(() => {
     return [
        { label: "Dashboard Super Admin", to: "/dashboardsuperadmin"},
        { label: "Monitoring Admin & User", to: "/superadmin/monitoring" },
        { label: "Data ATK User", to: "/superadmin/data-atk-user" },
        { label: "Master Data", to: "/superadmin/master-data" },
        { label: "Data Barang", to: "/superadmin/data-barang" },
        { label: "Grafik Belanja", to: "/superadmin/grafik-belanja" },
        { label: "Approval Pengajuan", to: "/approval" },
        { label: "Klaim Barang User", to: "/klaim-barang" },
        { label: "Monitoring Stok Real", to: "/monitoring-stok-real" },
        { label: "Tambah & Kelola User", to: "/tambahuser" },
        { label: "Atur Periode", to: "/periode", active: true  },
        { label: "Daftar Barang ATK", to: "/superadmin/daftar-barang" },
        { label: "Stock Opname Barang", to: "/stock-opname" },
        { label: "Support", to: "/support" },
      ];
  }, []);

  const getStatusBadge = (p) => {
    const now = new Date();
    const start = new Date(p.mulai);
    const end = new Date(p.selesai);

    if (now >= start && now <= end) {
      return (
        <span
          style={{
            padding: "4px 10px",
            borderRadius: "9999px",
            fontSize: "12px",
            fontWeight: 600,
            backgroundColor: "#dcfce7",
            color: "#16a34a",
          }}
        >
          ● Sedang Buka
        </span>
      );
    } else if (now < start) {
      return (
        <span
          style={{
            padding: "4px 10px",
            borderRadius: "9999px",
            fontSize: "12px",
            fontWeight: 600,
            backgroundColor: "#dbeafe",
            color: "#2563eb",
          }}
        >
          Akan Datang
        </span>
      );
    } else {
      return (
        <span
          style={{
            padding: "4px 10px",
            borderRadius: "9999px",
            fontSize: "12px",
            fontWeight: 600,
            backgroundColor: "#fee2e2",
            color: "#dc2626",
          }}
        >
          Sudah Ditutup
        </span>
      );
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
            const isActive = location.pathname === m.to;
            const isSupport = m.label === "Support";
            return (
              <div
                key={m.label}
                className={`menu-item ${isActive ? "active" : ""}`}
                style={{ cursor: isActive ? "default" : "pointer" }}
                onClick={() => {
                  if (!isActive) {
                    navigate(m.to);
                  }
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

        <div className="logout" onClick={() => navigate("/")}>
          Log Out
        </div>
      </aside>

      {/* MAIN */}
      <main className={`main ${!isSidebarOpen ? 'expanded' : ''}`}>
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
            <div className="topbar-title">Atur & Kelola Periode</div>
            <div className="topbar-sub">
              Super Admin dapat menambah, mengubah, dan menghapus periode pengajuan dan stock opname.
            </div>
          </div>
          </div>
          <div className="topbar-right">
            <img src="/LogoYarsiFull.jpeg" alt="Logo Universitas YARSI" className="topbar-logo-full" />
            <span>Role: </span>
            <RoleSwitcher />
          </div>
        </header>

        <section className="main-content">
          {/* CARD FORM ATUR PERIODE DENGAN NAVBAR TAB */}
          <div className="card">
            {/* SEGMENTED TAB SWITCH CONTROL */}
            <div
              style={{
                display: "inline-flex",
                backgroundColor: "#f3f4f6",
                padding: "4px",
                borderRadius: "12px",
                gap: "4px",
                marginBottom: "24px",
                border: "1px solid #e5e7eb",
                width: "fit-content",
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab("pengajuan")}
                style={{
                  padding: "9px 22px",
                  fontSize: "14px",
                  fontWeight: activeTab === "pengajuan" ? 700 : 600,
                  border: "none",
                  borderRadius: "9px",
                  cursor: "pointer",
                  background: activeTab === "pengajuan" ? "#005826" : "transparent",
                  color: activeTab === "pengajuan" ? "#ffffff" : "#64748b",
                  boxShadow: activeTab === "pengajuan" ? "0 4px 14px rgba(0, 88, 38, 0.35)" : "none",
                  borderLeft: activeTab === "pengajuan" ? "3.5px solid #d4af37" : "3.5px solid transparent",
                  transition: "all 0.2s ease-in-out",
                  outline: "none",
                }}
              >
                Periode Pengajuan
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("stock_opname")}
                style={{
                  padding: "9px 22px",
                  fontSize: "14px",
                  fontWeight: activeTab === "stock_opname" ? 700 : 600,
                  border: "none",
                  borderRadius: "9px",
                  cursor: "pointer",
                  background: activeTab === "stock_opname" ? "#005826" : "transparent",
                  color: activeTab === "stock_opname" ? "#ffffff" : "#64748b",
                  boxShadow: activeTab === "stock_opname" ? "0 4px 14px rgba(0, 88, 38, 0.35)" : "none",
                  borderLeft: activeTab === "stock_opname" ? "3.5px solid #d4af37" : "3.5px solid transparent",
                  transition: "all 0.2s ease-in-out",
                  outline: "none",
                }}
              >
                Periode Stock Opname
              </button>
            </div>

            {activeTab === "pengajuan" ? (
              /* TAB 1: PERIODE PENGAJUAN FORM */
              <>
                <div className="card-title">Tambah / Update Periode Pengajuan</div>
                <div className="card-subtitle">
                  Masukkan tahun akademik, tanggal & jam dimulainya pengajuan hingga batas akhirnya.
                </div>

                <form onSubmit={handleSimpan}>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 20,
                      maxWidth: 420,
                    }}
                  >
                    <div>
                      <label className="A">Tahun Akademik</label>
                      <select
                        className="input-text"
                        value={tahunAkademik}
                        onChange={(e) => setTahunAkademik(e.target.value)}
                      >
                        {daftarTahunAkademik.map((ta) => (
                          <option key={ta} value={ta}>
                            {ta}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="B">Mulai Pengajuan</label>
                      <input
                        type="datetime-local"
                        value={mulai}
                        className="input-text"
                        onChange={(e) => setMulai(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="C">Berakhir / Deadline</label>
                      <input
                        type="datetime-local"
                        value={selesai}
                        className="input-text"
                        onChange={(e) => setSelesai(e.target.value)}
                      />
                    </div>

                    <div style={{ display: "flex", gap: 10 }}>
                      <button type="submit" className="btn btn-primary" style={{ minWidth: "160px" }}>
                        Simpan Periode
                      </button>
                    </div>

                    {message && <p style={{ color: "green", fontWeight: 600 }}>{message}</p>}
                    {errorMsg && <p className="error-text">{errorMsg}</p>}
                  </div>
                </form>
              </>
            ) : (
              /* TAB 2: PERIODE STOCK OPNAME FORM */
              <>
                <div className="card-title">Tambah / Update Periode Stock Opname</div>
                <div className="card-subtitle">
                  Atur periode pencatatan stock opname barang ATK (Periode 1, Periode 2, Periode 3).
                </div>

                <form onSubmit={handleSimpanStockOpname}>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 20,
                      maxWidth: 420,
                    }}
                  >
                    <div>
                      <label className="A">Pilih Periode Stock Opname</label>
                      <select
                        className="input-text"
                        value={soSubPeriode}
                        onChange={(e) => setSoSubPeriode(e.target.value)}
                      >
                        <option value="Periode 1">Periode 1</option>
                        <option value="Periode 2">Periode 2</option>
                        <option value="Periode 3">Periode 3</option>
                      </select>
                    </div>

                    <div>
                      <label className="A">Tahun Akademik</label>
                      <select
                        className="input-text"
                        value={soTahunAkademik}
                        onChange={(e) => setSoTahunAkademik(e.target.value)}
                      >
                        {daftarTahunAkademik.map((ta) => (
                          <option key={ta} value={ta}>
                            {ta}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="B">Mulai Pencatatan</label>
                      <input
                        type="datetime-local"
                        value={soMulai}
                        className="input-text"
                        onChange={(e) => setSoMulai(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="C">Batas Akhir Pencatatan</label>
                      <input
                        type="datetime-local"
                        value={soSelesai}
                        className="input-text"
                        onChange={(e) => setSoSelesai(e.target.value)}
                      />
                    </div>

                    <div style={{ display: "flex", gap: 10 }}>
                      <button type="submit" className="btn btn-primary" style={{ minWidth: "160px" }}>
                        Simpan Periode
                      </button>
                    </div>

                    {soMessage && <p style={{ color: "green", fontWeight: 600 }}>{soMessage}</p>}
                    {soErrorMsg && <p className="error-text">{soErrorMsg}</p>}
                  </div>
                </form>
              </>
            )}
          </div>

          {/* CARD DAFTAR PERIODE */}
          <div className="card" style={{ marginTop: 24 }}>
            <div className="card-title">Daftar Seluruh Periode</div>
            <div className="card-subtitle" style={{ marginBottom: 16 }}>
              Daftar seluruh periode pengajuan dan periode stock opname yang telah dibuat di sistem.
            </div>

            {loading ? (
              <p>Memuat data periode...</p>
            ) : periodes.length === 0 ? (
              <p style={{ color: "#6b7280" }}>Belum ada periode yang dibuat.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e5e7eb", background: "#f9fafb" }}>
                      <th style={{ padding: "12px 16px" }}>Tahun Akademik</th>
                      <th style={{ padding: "12px 16px" }}>Jenis Periode</th>
                      <th style={{ padding: "12px 16px" }}>Mulai</th>
                      <th style={{ padding: "12px 16px" }}>Deadline / Batas Akhir</th>
                      <th style={{ padding: "12px 16px" }}>Status</th>
                      <th style={{ padding: "12px 16px", textAlign: "right" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {periodes.map((p) => {
                      const dateMulai = p.mulai
                        ? new Date(p.mulai).toLocaleString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "-";
                      const dateSelesai = p.selesai
                        ? new Date(p.selesai).toLocaleString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "-";

                      return (
                        <tr key={p.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                          <td style={{ padding: "14px 16px", fontWeight: 600 }}>{p.tahun_akademik}</td>
                          <td style={{ padding: "14px 16px", fontSize: 14 }}>
                            <span
                              style={{
                                padding: "4px 10px",
                                borderRadius: "9999px",
                                fontSize: "12px",
                                fontWeight: 600,
                                backgroundColor: p.jenis_periode?.includes("Stock Opname") ? "#fef3c7" : "#e0f2fe",
                                color: p.jenis_periode?.includes("Stock Opname") ? "#d97706" : "#0369a1",
                              }}
                            >
                              {p.jenis_periode || "Periode Pengajuan"}
                            </span>
                          </td>
                          <td style={{ padding: "14px 16px", fontSize: 14 }}>{dateMulai}</td>
                          <td style={{ padding: "14px 16px", fontSize: 14 }}>{dateSelesai}</td>
                          <td style={{ padding: "14px 16px" }}>{getStatusBadge(p)}</td>
                          <td style={{ padding: "14px 16px", textAlign: "right", whiteSpace: "nowrap" }}>
                            <div style={{ display: "inline-flex", gap: "8px", alignItems: "center", justifyContent: "flex-end" }}>
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(p)}
                                style={{
                                  padding: "6px 14px",
                                  fontSize: "12px",
                                  borderRadius: "8px",
                                  border: "1px solid #005826",
                                  backgroundColor: "#005826",
                                  color: "#ffffff",
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  transition: "all 0.15s ease-in-out",
                                  boxShadow: "0 1px 2px rgba(0, 88, 38, 0.15)",
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor = "#00441d";
                                  e.currentTarget.style.borderColor = "#00441d";
                                  e.currentTarget.style.boxShadow = "0 3px 8px rgba(0, 68, 29, 0.35)";
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = "#005826";
                                  e.currentTarget.style.borderColor = "#005826";
                                  e.currentTarget.style.boxShadow = "0 1px 2px rgba(0, 88, 38, 0.15)";
                                }}
                                title="Edit atau Perpanjang Periode"
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleHapusPeriode(p.id)}
                                style={{
                                  padding: "6px 14px",
                                  fontSize: "12px",
                                  borderRadius: "8px",
                                  border: "1px solid #dc2626",
                                  backgroundColor: "#dc2626",
                                  color: "#ffffff",
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  transition: "all 0.15s ease-in-out",
                                  boxShadow: "0 1px 2px rgba(220, 38, 38, 0.2)",
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor = "#b91c1c";
                                  e.currentTarget.style.borderColor = "#b91c1c";
                                  e.currentTarget.style.boxShadow = "0 3px 8px rgba(185, 28, 28, 0.35)";
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = "#dc2626";
                                  e.currentTarget.style.borderColor = "#dc2626";
                                  e.currentTarget.style.boxShadow = "0 1px 2px rgba(220, 38, 38, 0.2)";
                                }}
                                title="Hapus Periode"
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                </svg>
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* MODAL EDIT & PERPANJANG PERIODE */}
      {editModalOpen && editingPeriode && (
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
            padding: "20px",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !editSubmitting) {
              handleCloseEditModal();
            }
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              width: "100%",
              maxWidth: "520px",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "20px 24px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "linear-gradient(135deg, #005826 0%, #00441d 100%)",
                color: "#ffffff",
                borderTopLeftRadius: "16px",
                borderTopRightRadius: "16px",
                borderBottom: "3px solid #d4af37",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 700 }}>
                  Edit & Perpanjang Periode
                </h3>
                <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "#e2e8f0" }}>
                  Sesuaikan nama periode atau ubah tanggal akhir untuk memperpanjang
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseEditModal}
                disabled={editSubmitting}
                style={{
                  background: "rgba(255, 255, 255, 0.15)",
                  border: "none",
                  borderRadius: "8px",
                  color: "#ffffff",
                  cursor: "pointer",
                  padding: "6px 10px",
                  fontSize: "14px",
                  fontWeight: "bold",
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveEditPeriode}>
              <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "18px" }}>
                {/* Info Callout */}
                <div
                  style={{
                    backgroundColor: "#f0fdf4",
                    border: "1px solid #bbf7d0",
                    borderLeft: "4px solid #16a34a",
                    borderRadius: "8px",
                    padding: "12px 14px",
                    fontSize: "13px",
                    color: "#166534",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                  }}
                >
                  <span style={{ fontSize: "16px", lineHeight: "1" }}>💡</span>
                  <div>
                    <strong>Perpanjang Periode:</strong> Anda dapat memundurkan <b>Tanggal Berakhir</b> agar proses pengajuan atau stock opname tetap dapat dilakukan user.
                  </div>
                </div>

                {/* Field: Tahun Akademik / Nama Periode */}
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#374151", marginBottom: "6px" }}>
                    Nama Periode / Tahun Akademik <span style={{ color: "#dc2626" }}>*</span>
                  </label>
                  <input
                    type="text"
                    className="input-text"
                    value={editTahunAkademik}
                    onChange={(e) => setEditTahunAkademik(e.target.value)}
                    placeholder="Contoh: 2024/2025"
                    required
                    style={{ width: "100%" }}
                  />
                  <small style={{ color: "#6b7280", fontSize: "11px", marginTop: "3px", display: "block" }}>
                    Dapat disesuaikan jika terdapat kesalahan penulisan nama periode.
                  </small>
                </div>

                {/* Field: Jenis Periode */}
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#374151", marginBottom: "6px" }}>
                    Jenis Periode
                  </label>
                  <select
                    className="input-text"
                    value={editJenisPeriode}
                    onChange={(e) => setEditJenisPeriode(e.target.value)}
                    style={{ width: "100%" }}
                  >
                    <option value="Periode Pengajuan">Periode Pengajuan</option>
                    <option value="Stock Opname - Periode 1">Stock Opname - Periode 1</option>
                    <option value="Stock Opname - Periode 2">Stock Opname - Periode 2</option>
                    <option value="Stock Opname - Periode 3">Stock Opname - Periode 3</option>
                  </select>
                </div>

                {/* Field: Tanggal Mulai */}
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#374151", marginBottom: "6px" }}>
                    Tanggal & Jam Mulai <span style={{ color: "#dc2626" }}>*</span>
                  </label>
                  <input
                    type="datetime-local"
                    className="input-text"
                    value={editMulai}
                    onChange={(e) => setEditMulai(e.target.value)}
                    required
                    style={{ width: "100%" }}
                  />
                </div>

                {/* Field: Tanggal Berakhir / Deadline */}
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#374151", marginBottom: "6px" }}>
                    Tanggal & Jam Berakhir (Deadline / Perpanjang) <span style={{ color: "#dc2626" }}>*</span>
                  </label>
                  <input
                    type="datetime-local"
                    className="input-text"
                    value={editSelesai}
                    onChange={(e) => setEditSelesai(e.target.value)}
                    required
                    style={{ width: "100%", borderColor: "#16a34a" }}
                  />
                  <small style={{ color: "#005826", fontSize: "11px", fontWeight: 600, marginTop: "3px", display: "block" }}>
                    Ubah ke tanggal mendatang untuk memperpanjang durasi periode.
                  </small>
                </div>

                {/* Error message */}
                {editErrorMsg && (
                  <div
                    style={{
                      padding: "10px 14px",
                      backgroundColor: "#fef2f2",
                      border: "1px solid #fecaca",
                      borderRadius: "8px",
                      color: "#dc2626",
                      fontSize: "13px",
                      fontWeight: 500,
                    }}
                  >
                    ⚠️ {editErrorMsg}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div
                style={{
                  padding: "16px 24px",
                  borderTop: "1px solid #f1f5f9",
                  backgroundColor: "#f8fafc",
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "12px",
                  borderBottomLeftRadius: "16px",
                  borderBottomRightRadius: "16px",
                }}
              >
                <button
                  type="button"
                  onClick={handleCloseEditModal}
                  disabled={editSubmitting}
                  style={{
                    padding: "9px 18px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#475569",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  style={{
                    padding: "9px 22px",
                    borderRadius: "8px",
                    border: "none",
                    background: editSubmitting ? "#9ca3af" : "#005826",
                    color: "#ffffff",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: editSubmitting ? "not-allowed" : "pointer",
                    boxShadow: "0 2px 4px rgba(0, 88, 38, 0.2)",
                  }}
                >
                  {editSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}