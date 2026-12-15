import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import useSupportUnread from "../../hooks/useSupportUnread";

const API_BASE = import.meta.env.VITE_API_BASE;

const PRIORITY_CONFIG = {
  low: { label: "Low", bg: "#dcfce7", color: "#16a34a", border: "#bbf7d0" },
  medium: { label: "Medium", bg: "#fef3c7", color: "#d97706", border: "#fde68a" },
  high: { label: "High", bg: "#fee2e2", color: "#dc2626", border: "#fecaca" },
};

const STATUS_CONFIG = {
  open: { label: "Open", bg: "#dbeafe", color: "#2563eb", border: "#bfdbfe", icon: "📋" },
  process: { label: "Di Proses", bg: "#fef3c7", color: "#d97706", border: "#fde68a", icon: "⚙️" },
  complete: { label: "Selesai", bg: "#dcfce7", color: "#16a34a", border: "#bbf7d0", icon: "✅" },
};

export default function TicketList({ showCreateButton = true }) {
  const token = localStorage.getItem("token");
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterPriority, setFilterPriority] = useState("all");
  const currentUser = JSON.parse(localStorage.getItem("user") || "{}");
  const userRole = String(currentUser?.role || "").toLowerCase();
  const isAdmin = userRole === "admin" || userRole === "superadmin";
  const activeRoleHeader = userRole || "user";
  const { supportUnreadCount } = useSupportUnread(userRole);

  const markSupportNotificationsAsRead = async () => {
    try {
      await fetch(`${API_BASE}/notifications/mark-all-read?user_id=${currentUser?.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });
    } catch (err) {
      console.error("Gagal menandai notifikasi sebagai dibaca:", err);
    }
  };

  const markAllTicketsAsRead = async () => {
    const result = await Swal.fire({
      title: "Tandai Semua Pesan sebagai Dibaca?",
      text: "Semua notifikasi pesan yang belum dibaca akan ditandai sebagai dibaca.",
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#f59e0b",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Tandai Semua",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      const res = await fetch(`${API_BASE}/admin/support-tickets/mark-all-read`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "X-Active-Role": activeRoleHeader,
        },
      });

      const data = await res.json();

      if (!res.ok || data.success === false) {
        throw new Error(data.message || "Gagal menandai semua pesan sebagai dibaca.");
      }

      setTickets((prev) =>
        prev.map((t) => ({ ...t, unread_count: 0 }))
      );

      window.dispatchEvent(new CustomEvent("support-unread-refresh"));
      window.dispatchEvent(new CustomEvent("support-unread-update", { detail: { count: 0 } }));

      Swal.fire({
        icon: "success",
        title: "Berhasil",
        text: "Semua pesan berhasil ditandai sebagai dibaca.",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Gagal",
        text: err.message || "Terjadi kesalahan saat menandai pesan.",
      });
    }
  };

  const loadTickets = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/support-tickets`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "X-Active-Role": activeRoleHeader,
        },
      });
      
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        console.error("Gagal parse JSON:", text);
        throw new Error("Respons dari server tidak valid");
      }
      
      if (data.success) {
        setTickets(data.tickets || []);
      } else {
        throw new Error(data.message || "Gagal memuat tiket");
      }
    } catch (err) {
      console.error("Gagal memuat tiket:", err);
      setErrorMsg(err.message || "Gagal memuat data tiket");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const STATUS_ORDER = { open: 0, read: 1, process: 2, complete: 3 };
  const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

  const filteredTickets = tickets
    .filter((ticket) => {
      const matchStatus = filterStatus === "all" || ticket.status === filterStatus;
      const matchPriority = filterPriority === "all" || ticket.priority === filterPriority;
      return matchStatus && matchPriority;
    })
    .sort((a, b) => {
      const statusDiff = (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9);
      if (statusDiff !== 0) return statusDiff;
      return (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9);
    });

  const handleDelete = async (ticket) => {
    const result = await Swal.fire({
      title: "Hapus Tiket?",
      html: `Anda akan menghapus tiket <b>${ticket.subject}</b>.<br>Tindakan ini tidak dapat dibatalkan.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      const res = await fetch(`${API_BASE}/support-tickets/${ticket.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      const data = await res.json();

      if (!res.ok || data.success === false) {
        throw new Error(data.message || "Gagal menghapus tiket");
      }

      setTickets((prev) => prev.filter((t) => t.id !== ticket.id));

      Swal.fire({
        icon: "success",
        title: "Terhapus",
        text: "Tiket berhasil dihapus.",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Gagal",
        text: err.message || "Terjadi kesalahan saat menghapus tiket.",
      });
    }
  };

  const getPriorityIcon = (priority) => {
    switch (priority) {
      case "high": return "🔴";
      case "medium": return "🟡";
      case "low": return "🟢";
      default: return "⚪";
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "open": return "📋";
      case "read": return "👁️";
      case "process": return "⚙️";
      case "complete": return "✅";
      default: return "📋";
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 style={{ margin: "0 0 4px 0", fontSize: 20, color: "#0f172a" }}>Daftar Tiket Support</h2>
          <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
            {showCreateButton ? "Buat dan kelola tiket support Anda" : "Kelola dan pantau tiket support dari user"}
          </p>
        </div>
        {showCreateButton && (
          <button
            onClick={() => navigate("/support/open-ticket")}
            style={{
              padding: "10px 20px",
              borderRadius: 8,
              border: "none",
              background: "#2563eb",
              color: "#fff",
              cursor: "pointer",
              fontWeight: 700,
              fontSize: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span>+</span> Buat Tiket Baru
          </button>
        )}
      </div>

      {errorMsg && (
        <div style={{ textAlign: "center", padding: "40px 0", color: "#dc2626", background: "#fef2f2", borderRadius: 12, border: "1px solid #fecaca", marginBottom: 20 }}>
          <div style={{ fontSize: 24, marginBottom: 8 }}>⚠️</div>
          <p style={{ margin: 0, fontSize: 14 }}>{errorMsg}</p>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: "center", padding: "60px 0", color: "#64748b" }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
          <p>Memuat tiket...</p>
        </div>
      ) : filteredTickets.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px 0", color: "#94a3b8", background: "#f8fafc", borderRadius: 12, border: "2px dashed #e2e8f0" }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🎫</div>
          <p style={{ margin: "0 0 16px 0", fontSize: 16, fontWeight: 600, color: "#475569" }}>
            {tickets.length === 0 ? "Belum ada tiket support" : "Tidak ada tiket yang cocok dengan filter"}
          </p>
          <p style={{ margin: "0 0 20px 0", fontSize: 14 }}>
            {tickets.length === 0 ? "Buat tiket pertama untuk mendapatkan bantuan dari tim kami" : "Coba ubah filter untuk melihat tiket lain"}
          </p>
          {tickets.length === 0 && showCreateButton && (
            <button
              onClick={() => navigate("/support/open-ticket")}
              style={{
                padding: "10px 20px",
                borderRadius: 8,
                border: "none",
                background: "#2563eb",
                color: "#fff",
                cursor: "pointer",
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              Buat Tiket Pertama
            </button>
          )}
        </div>
      ) : (
        <div>
          <div style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                fontSize: 13,
                background: "#fff",
                cursor: "pointer",
              }}
            >
              <option value="all">Semua Status</option>
              <option value="open">Open</option>
              <option value="process">Di Proses</option>
              <option value="complete">Selesai</option>
            </select>
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                fontSize: 13,
                background: "#fff",
                cursor: "pointer",
              }}
            >
              <option value="all">Semua Prioritas</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            {isAdmin && (
              <button
                type="button"
                onClick={markAllTicketsAsRead}
                disabled={supportUnreadCount === 0}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "1.5px solid #f59e0b",
                  background: supportUnreadCount > 0 ? "#fffbeb" : "#f8fafc",
                  color: supportUnreadCount > 0 ? "#b45309" : "#94a3b8",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: supportUnreadCount > 0 ? "pointer" : "not-allowed",
                  opacity: supportUnreadCount > 0 ? 1 : 0.6,
                  transition: "all 0.2s ease",
                  whiteSpace: "nowrap",
                }}
              >
                Tandai Baca Semua Pesan
              </button>
            )}
          </div>

          <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e2e8f0", overflow: "hidden" }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f0", background: "#f8fafc" }}>
                    <th style={{ padding: "14px 16px", fontSize: 12, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em" }}>No</th>
                    <th style={{ padding: "14px 16px", fontSize: 12, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em" }}>Perihal</th>
                    <th style={{ padding: "14px 16px", fontSize: 12, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em" }}>Prioritas</th>
                    <th style={{ padding: "14px 16px", fontSize: 12, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em" }}>Status</th>
                    <th style={{ padding: "14px 16px", fontSize: 12, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em" }}>Dibuat</th>
                    <th style={{ padding: "14px 16px", fontSize: 12, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "right" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTickets.map((ticket, index) => {
                    const priorityConfig = PRIORITY_CONFIG[ticket.priority] || PRIORITY_CONFIG.medium;
                    const statusConfig = STATUS_CONFIG[ticket.status] || STATUS_CONFIG.open;
                    return (
                      <tr key={ticket.id} style={{ borderBottom: "1px solid #f1f5f9", transition: "background 0.15s" }} onMouseEnter={(e) => e.currentTarget.style.background = "#f8fafc"} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                        <td style={{ padding: "16px", fontSize: 13, color: "#64748b", fontWeight: 600 }}>{index + 1}</td>
                        <td style={{ padding: "16px", maxWidth: 300 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                            <span style={{ fontWeight: 600, fontSize: 14, color: "#0f172a" }}>{ticket.subject}</span>
                            {ticket.unread_count > 0 && (
                              <span style={{
                                background: "#ef4444",
                                color: "#ffffff",
                                fontSize: 11,
                                fontWeight: 800,
                                padding: "2px 8px",
                                borderRadius: 999,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                boxShadow: "0 2px 6px rgba(239, 68, 68, 0.3)",
                              }}>
                                ✉️ {ticket.unread_count} pesan baru
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 12, color: "#64748b", lineHeight: 1.5, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                            {ticket.message}
                          </div>
                        </td>
                        <td style={{ padding: "16px" }}>
                          <span style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "5px 12px",
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 700,
                            background: priorityConfig.bg,
                            color: priorityConfig.color,
                            border: `1px solid ${priorityConfig.border}`,
                          }}>
                            <span>{getPriorityIcon(ticket.priority)}</span>
                            {priorityConfig.label}
                          </span>
                        </td>
                        <td style={{ padding: "16px" }}>
                          <span style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "5px 12px",
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 700,
                            background: statusConfig.bg,
                            color: statusConfig.color,
                            border: `1px solid ${statusConfig.border}`,
                          }}>
                            <span>{getStatusIcon(ticket.status)}</span>
                            {statusConfig.label}
                          </span>
                        </td>
                        <td style={{ padding: "16px", fontSize: 13, color: "#64748b" }}>
                          {ticket.created_at ? new Date(ticket.created_at).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          }) : "-"}
                        </td>
                        <td style={{ padding: "16px", textAlign: "right" }}>
                          <button
                            onClick={() => navigate(`/support/${ticket.id}`)}
                            style={{
                              padding: "7px 14px",
                              marginRight: 6,
                              background: "#0ea5e9",
                              color: "#fff",
                              border: "none",
                              borderRadius: 6,
                              cursor: "pointer",
                              fontSize: 12,
                              fontWeight: 600,
                            }}
                          >
                            Lihat
                          </button>
                          {isAdmin && (
                            <button
                              onClick={() => handleDelete(ticket)}
                              style={{
                                padding: "7px 14px",
                                background: "#dc2626",
                                color: "#fff",
                                border: "none",
                                borderRadius: 6,
                                cursor: "pointer",
                                fontSize: 12,
                                fontWeight: 600,
                              }}
                            >
                              Hapus
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
