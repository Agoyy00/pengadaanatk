import DesktopSidebarToggle from '../../components/DesktopSidebarToggle';
import React, { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import Swal from "sweetalert2";
import "../../css/layout.css";
import "../../css/tabel.css";
import RoleSwitcher from "../../components/RoleSwitcher";
import SidebarLogo from "../../components/SidebarLogo";
import useSupportUnread from "../../hooks/useSupportUnread";
const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

export default function MasterData() {
  const navigate = useNavigate();
  const location = useLocation();

  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;
  const role = String(currentUser?.role || "").toLowerCase().replace(/[\s_]+/g, "");
  const { supportUnreadCount } = useSupportUnread("superadmin");

  const [activeTab, setActiveTab] = useState("unit");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [newValue, setNewValue] = useState("");
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!currentUser?.id) return;
    if (role !== "superadmin") {
      alert("Akses ditolak. Halaman ini khusus Super Admin.");
      navigate("/dashboardsuperadmin");
      return;
    }
    loadItems();
  }, [activeTab]);

  const loadItems = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/options/${activeTab}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setItems(json.data);
      }
    } catch (err) {
      console.error("Gagal memuat data:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async () => {
    if (!newValue.trim()) {
      Swal.fire("Validasi Gagal", "Nama opsi tidak boleh kosong.", "warning");
      return;
    }
    setProcessing(true);
    try {
      const res = await fetch(`${API_BASE}/options/${activeTab}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({ value: newValue.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal menambah data.");
      }
      Swal.fire({ icon: "success", title: "Berhasil", text: "Data berhasil ditambahkan.", timer: 1500, showConfirmButton: false });
      setNewValue("");
      setShowAddModal(false);
      loadItems();
    } catch (err) {
      Swal.fire("Gagal", err.message || "Terjadi kesalahan.", "error");
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async (id, value) => {
    const result = await Swal.fire({
      title: "Hapus Data?",
      text: `Apakah Anda yakin ingin menghapus "${value}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
    });
    if (!result.isConfirmed) return;
    try {
      const res = await fetch(`${API_BASE}/options/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal menghapus data.");
      }
      Swal.fire({ icon: "success", title: "Terhapus", text: "Data berhasil dihapus.", timer: 1500, showConfirmButton: false });
      loadItems();
    } catch (err) {
      Swal.fire("Gagal", err.message || "Terjadi kesalahan.", "error");
    }
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditValue(item.value);
  };

  const saveEdit = async () => {
    if (!editValue.trim()) {
      Swal.fire("Validasi Gagal", "Nama opsi tidak boleh kosong.", "warning");
      return;
    }
    setProcessing(true);
    try {
      const res = await fetch(`${API_BASE}/options/${editingId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({ value: editValue.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Gagal memperbarui data.");
      }
      Swal.fire({ icon: "success", title: "Berhasil", text: "Data berhasil diperbarui.", timer: 1500, showConfirmButton: false });
      setEditingId(null);
      setEditValue("");
      loadItems();
    } catch (err) {
      Swal.fire("Gagal", err.message || "Terjadi kesalahan.", "error");
    } finally {
      setProcessing(false);
    }
  };

  const filteredItems = items.filter((item) =>
    item.value.toLowerCase().includes(search.toLowerCase())
  );

  const sidebarMenus = useMemo(() => {
      return [
        { label: "Dashboard Super Admin", to: "/dashboardsuperadmin"},
        { label: "Monitoring Admin & User", to: "/superadmin/monitoring" },
        { label: "Data ATK User", to: "/superadmin/data-atk-user" },
        { label: "Master Data", to: "/superadmin/master-data", active: true },
        { label: "Data Barang", to: "/superadmin/data-barang" },
        { label: "Grafik Belanja", to: "/superadmin/grafik-belanja" },
        { label: "Approval Pengajuan", to: "/approval" },
        { label: "Klaim Barang User", to: "/klaim-barang" },
        { label: "Monitoring Stok Real", to: "/monitoring-stok-real" },
        { label: "Tambah & Kelola User", to: "/tambahuser" }, 
        { label: "Atur Periode", to: "/periode" },
        { label: "Daftar Barang ATK", to: "/superadmin/daftar-barang"},
        { label: "Stock Opname Barang", to: "/stock-opname" },
        { label: "Support", to: "/support" }
      ];
    }, []);

  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);

  const getLabel = (type) => {
    if (type === "unit") return "Unit / Bagian";
    if (type === "jabatan") return "Jabatan";
    return type;
  };

  return (
    <div className="layout">
      <DesktopSidebarToggle isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />
      {isSidebarOpen && <div className="sidebar-overlay open" onClick={() => setIsSidebarOpen(false)} />}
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
        <div className="logout" onClick={() => { localStorage.removeItem("user"); localStorage.removeItem("token"); window.location.href = "/"; }} style={{ cursor: "pointer" }}>
          Log Out
        </div>
      </aside>

      <main className={`main ${!isSidebarOpen ? "expanded" : ""}`}>
        <header className={`topbar ${!isSidebarOpen ? "expanded" : ""}`}>
          <div className="topbar-left-wrapper">
            <button className={`hamburger-menu ${isSidebarOpen ? "open" : ""}`} onClick={() => setIsSidebarOpen(!isSidebarOpen)} aria-label="Toggle Sidebar">
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
            </button>
            <div>
              <div className="topbar-title">Kelola Master Data</div>
              <div className="topbar-sub">Pengelolaan referensi data sistem ATK</div>
            </div>
          </div>
          <div className="topbar-right">
            <img src="/LogoYarsiFull.jpeg" alt="Logo Universitas YARSI" className="topbar-logo-full" />
            <span>Role: </span>
            <RoleSwitcher />
          </div>
        </header>

        <section className="main-content">
          <div className="card">
            <div className="card-title">Kelola Referensi Data</div>
            <div className="card-subtitle">Tambah, edit, dan hapus data referensi seperti Unit/Bagian dan Jabatan.</div>

            {/* TABS */}
            <div style={{ display: "flex", gap: 8, marginBottom: 20, marginTop: 16, borderBottom: "2px solid #e2e8f0", paddingBottom: 0 }}>
              {[
                { key: "unit", label: "Unit / Bagian" },
                { key: "jabatan", label: "Jabatan" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => { setActiveTab(tab.key); setSearch(""); }}
                  style={{
                    padding: "10px 20px",
                    border: "none",
                    borderBottom: `3px solid ${activeTab === tab.key ? "#005826" : "transparent"}`,
                    background: "transparent",
                    color: activeTab === tab.key ? "#005826" : "#64748b",
                    fontWeight: activeTab === tab.key ? 700 : 500,
                    fontSize: 14,
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TOOLBAR */}
            <div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, padding: "8px 14px", flex: "1 1 260px", minWidth: 220 }}>
                <span style={{ color: "#94a3b8", fontSize: 14 }}>🔍</span>
                <input
                  type="text"
                  placeholder={`Cari ${getLabel(activeTab)}...`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ border: "none", background: "transparent", outline: "none", width: "100%", fontSize: 13.5 }}
                />
              </div>
              <button
                type="button"
                onClick={() => { setShowAddModal(true); setNewValue(""); }}
                style={{
                  padding: "8px 18px",
                  borderRadius: 8,
                  border: "none",
                  background: "linear-gradient(135deg, #005826, #16a34a)",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  boxShadow: "0 2px 6px rgba(0,88,38,0.25)",
                }}
              >
                + Tambah {getLabel(activeTab)}
              </button>
            </div>

            {/* TABLE */}
            {loading ? (
              <div style={{ textAlign: "center", padding: "40px 0", color: "#64748b" }}>Sedang memuat...</div>
            ) : filteredItems.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 0", color: "#9ca3af" }}>
                Belum ada data {getLabel(activeTab)}.
              </div>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: 60 }}>No</th>
                      <th>Nama {getLabel(activeTab)}</th>
                      <th style={{ width: 160 }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((item, idx) => (
                      <tr key={item.id}>
                        <td style={{ textAlign: "center", color: "#64748b", fontWeight: 600 }}>{idx + 1}</td>
                        <td>
                          {editingId === item.id ? (
                            <input
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              style={{
                                width: "100%",
                                padding: "8px 12px",
                                borderRadius: 6,
                                border: "2px solid #2563eb",
                                fontSize: 14,
                                outline: "none",
                                boxSizing: "border-box",
                              }}
                              autoFocus
                            />
                          ) : (
                            <span style={{ fontSize: 14, color: "#1e293b" }}>{item.value}</span>
                          )}
                        </td>
                        <td>
                          {editingId === item.id ? (
                            <div style={{ display: "flex", gap: 6 }}>
                              <button
                                type="button"
                                onClick={saveEdit}
                                disabled={processing}
                                style={{
                                  padding: "5px 12px", borderRadius: 6, border: "none",
                                  background: "#16a34a", color: "#fff", fontSize: 12, fontWeight: 600, cursor: "pointer",
                                }}
                              >
                                Simpan
                              </button>
                              <button
                                type="button"
                                onClick={() => { setEditingId(null); setEditValue(""); }}
                                style={{
                                  padding: "5px 12px", borderRadius: 6, border: "1px solid #cbd5e1",
                                  background: "#fff", color: "#475569", fontSize: 12, fontWeight: 600, cursor: "pointer",
                                }}
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: "flex", gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                style={{
                                  padding: "5px 12px", borderRadius: 6, border: "1px solid #eab308",
                                  background: "#fffbeb", color: "#92400e", fontSize: 12, fontWeight: 600, cursor: "pointer",
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(item.id, item.value)}
                                style={{
                                  padding: "5px 12px", borderRadius: 6, border: "1px solid #dc2626",
                                  background: "#fef2f2", color: "#991b1b", fontSize: 12, fontWeight: 600, cursor: "pointer",
                                }}
                              >
                                Hapus
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* ADD MODAL */}
        {showAddModal && (
          <div
            style={{
              position: "fixed", inset: 0, zIndex: 9999,
              background: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(4px)",
              display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
            }}
            onClick={() => setShowAddModal(false)}
          >
            <div
              style={{
                background: "#fff", borderRadius: 18, width: "100%", maxWidth: 500, padding: 28,
                boxShadow: "0 25px 50px -12px rgba(0,0,0,0.25)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 style={{ margin: "0 0 8px 0", fontSize: 18, fontWeight: 700, color: "#0f172a" }}>
                Tambah {getLabel(activeTab)}
              </h3>
              <p style={{ margin: "0 0 20px 0", fontSize: 13, color: "#64748b" }}>
                Masukkan nama {getLabel(activeTab).toLowerCase()} baru.
              </p>
              <input
                type="text"
                placeholder={`Contoh: ${getLabel(activeTab) === "Unit / Bagian" ? "Fakultas Baru" : "Jabatan Baru"}`}
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                style={{
                  width: "100%", padding: "12px 16px", borderRadius: 10,
                  border: "1.5px solid #cbd5e1", fontSize: 14, boxSizing: "border-box", marginBottom: 20,
                }}
                autoFocus
              />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  style={{
                    padding: "10px 18px", borderRadius: 10, border: "1px solid #cbd5e1",
                    background: "#fff", color: "#475569", fontWeight: 600, fontSize: 13.5, cursor: "pointer",
                  }}
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={processing}
                  style={{
                    padding: "10px 22px", borderRadius: 10, border: "none",
                    background: processing ? "#94a3b8" : "linear-gradient(135deg, #005826, #16a34a)",
                    color: "#fff", fontWeight: 700, fontSize: 13.5, cursor: processing ? "not-allowed" : "pointer",
                    display: "inline-flex", alignItems: "center", gap: 8,
                  }}
                >
                  {processing ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}