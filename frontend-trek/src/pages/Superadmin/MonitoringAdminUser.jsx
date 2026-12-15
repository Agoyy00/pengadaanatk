import DesktopSidebarToggle from '../../components/DesktopSidebarToggle';
import { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../../css/layout.css";
import "../../css/tabel.css";
import RoleSwitcher from "../../components/RoleSwitcher";
import SidebarLogo from "../../components/SidebarLogo";
import Swal from "sweetalert2";
import useSupportUnread from "../../hooks/useSupportUnread";
import api from "../../api";
import {
  FaTrash,
  FaCheck,
  FaTimes,
  FaUndo,
  FaEye,
  FaSearch,
  FaFilter,
  FaBuilding,
  FaExclamationTriangle,
  FaCheckCircle,
  FaClock,
  FaCalendarAlt,
  FaCheckDouble,
  FaTimesCircle,
  FaBoxes,
  FaUserTie,
  FaSyncAlt,
} from "react-icons/fa";

const API_BASE = import.meta.env.VITE_API_BASE;

export default function MonitoringAdminUser({ defaultTab }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { supportUnreadCount } = useSupportUnread("superadmin");

  // Tab state: "admin" | "user"
  const [activeTab, setActiveTab] = useState(() => {
    if (defaultTab) return defaultTab;
    if (location.pathname.includes("monitoring-user")) return "user";
    if (location.pathname.includes("monitoring-admin")) return "admin";
    return "admin";
  });

  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;
  const token = localStorage.getItem("token");

  const sidebarMenus = useMemo(() => {
     return [
        { label: "Dashboard Super Admin", to: "/dashboardsuperadmin"},
        { label: "Monitoring Admin & User", to: "/superadmin/monitoring", active: true },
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

  // =========================================================
  // 🔹 STATE UNTUK MONITORING ADMIN
  // =========================================================
  const [loadingAdmin, setLoadingAdmin] = useState(true);
  const [admins, setAdmins] = useState([]);
  const [searchTermAdmin, setSearchTermAdmin] = useState("");
  const [filterTypeAdmin, setFilterTypeAdmin] = useState("all"); // "all", "done", "pending"
  const [allRequestsAdmin, setAllRequestsAdmin] = useState([]);
  const [allStockOpnamesAdmin, setAllStockOpnamesAdmin] = useState([]);
  const [selectedLogGroup, setSelectedLogGroup] = useState(null);

  // =========================================================
  // 🔹 STATE UNTUK MONITORING USER
  // =========================================================
  const [loadingUser, setLoadingUser] = useState(true);
  const [userRequests, setUserRequests] = useState([]);
  const [userStockOpnames, setUserStockOpnames] = useState([]);

  // Modul 1: Filter Pengajuan ATK User
  const [searchPengajuan, setSearchPengajuan] = useState("");
  const [unitFilterPengajuan, setUnitFilterPengajuan] = useState("all");
  const [statusFilterPengajuan, setStatusFilterPengajuan] = useState("all");
  const [selectedUserRequest, setSelectedUserRequest] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [verifyingPengajuanId, setVerifyingPengajuanId] = useState(null);

  // Modul 2: Filter Stock Opname User
  const [searchStockOpname, setSearchStockOpname] = useState("");
  const [unitFilterStockOpname, setUnitFilterStockOpname] = useState("all");
  const [statusFilterStockOpname, setStatusFilterStockOpname] = useState("all");

  // Modul 2: Modal Detail Item Stock Opname Per Unit (Child View)
  const [selectedUnitName, setSelectedUnitName] = useState(null);
  const [selectedOpnameItemIds, setSelectedOpnameItemIds] = useState([]);
  const [searchItemInModal, setSearchItemInModal] = useState("");
  const [processingItemId, setProcessingItemId] = useState(null);
  const [bulkProcessing, setBulkProcessing] = useState(false);

  // Helper date parsing
  const parseSafeDate = (dateStr) => {
    if (!dateStr) return new Date();
    let formattedStr = dateStr;
    if (typeof dateStr === "string" && dateStr.includes(" ")) {
      formattedStr = dateStr.replace(" ", "T");
    }
    const date = new Date(formattedStr);
    return isNaN(date.getTime()) ? new Date() : date;
  };

  const formatDateTimeIndo = (dateObj) => {
    if (!dateObj) return "";
    const hari = dateObj.toLocaleDateString("id-ID", { weekday: "long" });
    const tgl = dateObj.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
    const jam = dateObj.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).replace(".", ":");
    return `${hari}, ${tgl} • ${jam} WIB`;
  };

  const formatRupiah = (number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(number);
  };

  const CORE_ADMIN_TASKS = [
    { key: "verifikasi_pengajuan", name: "Verifikasi Pengajuan" },
    { key: "barang_create", name: "Tambah Barang Baru" },
    { key: "atur_periode", name: "Atur Periode Pengajuan" },
    { key: "stock_opname_verify", name: "Verifikasi Stock Opname" }
  ];

  // Load Data Admin
  useEffect(() => {
    fetchAdminData();
    fetchUserData();
  }, []);

  const fetchAdminData = async () => {
    try {
      setLoadingAdmin(true);

      const [resUsers, resLogs, resUserReqs, resSO] = await Promise.all([
        api.get('/users'),
        api.get('/monitoring/admin'),
        api.get('/monitoring/user'),
        api.get('/stock-opname'),
      ]);

      const dataUsers = resUsers.data;
      const dataLogs = resLogs.data;
      const dataUserReqs = resUserReqs.data;
      const dataSO = resSO.data;

      const adminUsers = Array.isArray(dataUsers)
        ? dataUsers.filter((u) => u.role_id === 2 || (u.role && u.role.name === "admin"))
        : [];
      const logsList = dataLogs.success ? dataLogs.logs || [] : [];
      const reqList = dataUserReqs.success ? dataUserReqs.requests || [] : [];
      setAllRequestsAdmin(reqList);
      const soList = dataSO.success ? dataSO.data || [] : [];
      setAllStockOpnamesAdmin(soList);

      const adminsWithLogs = adminUsers.map((admin) => {
        const parsedLogs = logsList
          .filter((log) => log.user_id === admin.id)
          .map((log) => {
            const logDate = parseSafeDate(log.created_at);
            let detailsObj = {};
            if (typeof log.details === "string") {
              try { detailsObj = JSON.parse(log.details); } catch (e) {}
            } else if (typeof log.details === "object" && log.details !== null) {
              detailsObj = log.details;
            }

            const isRejected =
              detailsObj.status === "ditolak_admin" ||
              log.action === "tolak_pengajuan" ||
              (log.description || "").toLowerCase().includes("ditolak") ||
              (log.description || "").toLowerCase().includes("menolak");

            const actualTask = isRejected ? "tolak_pengajuan" : log.action;
            const matchReq = (log.description || "").match(/Pengajuan #(\d+)/i);
            const reqId = matchReq ? parseInt(matchReq[1]) : (detailsObj.pengajuan_id || null);
            const matchSO = (log.description || "").match(/Stock Opname #(\d+)/i);
            const soId = matchSO ? parseInt(matchSO[1]) : (detailsObj.stock_opname_id || null);

            return {
              logId: log.id,
              adminName: admin.name,
              adminEmail: admin.email,
              waktu: logDate,
              tugas: actualTask,
              isRejected: isRejected,
              rawAction: log.action,
              rawDescription: log.description,
              detailsObj: detailsObj,
              reqId: reqId,
              soId: soId,
              dateTimeStr: formatDateTimeIndo(logDate),
            };
          })
          .sort((a, b) => b.waktu - a.waktu);

        const groupedMap = {};
        parsedLogs.forEach((logItem) => {
          if (!groupedMap[logItem.tugas]) {
            groupedMap[logItem.tugas] = {
              id: `group-${logItem.tugas}-${admin.id}`,
              adminName: admin.name,
              adminEmail: admin.email,
              tugas: logItem.tugas,
              isRejected: logItem.isRejected,
              latestWaktu: logItem.waktu,
              dateTimeStr: logItem.dateTimeStr,
              count: 0,
              logs: [],
            };
          }
          groupedMap[logItem.tugas].count += 1;
          groupedMap[logItem.tugas].logs.push(logItem);
        });

        const adminCompletedGrouped = Object.values(groupedMap);
        const unperformedTasks = CORE_ADMIN_TASKS.filter((taskDef) => {
          return !adminCompletedGrouped.some((grp) => grp.tugas === taskDef.key);
        }).map((taskDef) => ({
          id: `pending-${taskDef.key}-${admin.id}`,
          tugas: taskDef.key,
        }));

        return {
          ...admin,
          completedTasks: adminCompletedGrouped,
          pendingTasks: unperformedTasks,
        };
      });

      setAdmins(adminsWithLogs);
    } catch (err) {
      console.error("Gagal memuat data monitoring admin:", err);
    } finally {
      setLoadingAdmin(false);
    }
  };

  const fetchUserData = async () => {
    try {
      setLoadingUser(true);

      const [res, resSO] = await Promise.all([
        api.get('/monitoring/user'),
        api.get('/stock-opname'),
      ]);

      const data = res.data;
      const dataSO = resSO.data;

      if (data.success) setUserRequests(data.requests || []);
      if (dataSO.success) setUserStockOpnames(dataSO.data || []);
    } catch (err) {
      console.error("Gagal memuat data monitoring user:", err);
    } finally {
      setLoadingUser(false);
    }
  };

  // Format Nama Tugas Admin
  const formatTugasName = (tugas) => {
    if (!tugas) return "-";
    switch (tugas) {
      case "verifikasi_pengajuan": return "Verifikasi Pengajuan";
      case "tolak_pengajuan": return "Penolakan Pengajuan";
      case "barang_create": return "Tambah Barang Baru";
      case "atur_periode": return "Atur Periode Pengajuan";
      case "stock_opname_verify": return "Verifikasi Stock Opname";
      default: return tugas.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    }
  };

  // Filter Completed & Pending Admin
  const filteredAdminsCompleted = useMemo(() => {
    return admins.filter((admin) => {
      if (!admin.completedTasks || admin.completedTasks.length === 0) return false;
      const matchName = (admin.name || "").toLowerCase().includes(searchTermAdmin.toLowerCase());
      const matchEmail = (admin.email || "").toLowerCase().includes(searchTermAdmin.toLowerCase());
      const matchTasks = admin.completedTasks.some(
        (t) => (formatTugasName(t.tugas) || "").toLowerCase().includes(searchTermAdmin.toLowerCase())
      );
      return matchName || matchEmail || matchTasks;
    });
  }, [admins, searchTermAdmin]);

  const filteredAdminsPending = useMemo(() => {
    return admins.filter((admin) => {
      if (!admin.pendingTasks || admin.pendingTasks.length === 0) return false;
      const matchName = (admin.name || "").toLowerCase().includes(searchTermAdmin.toLowerCase());
      const matchEmail = (admin.email || "").toLowerCase().includes(searchTermAdmin.toLowerCase());
      const matchTasks = admin.pendingTasks.some(
        (t) => (formatTugasName(t.tugas) || "").toLowerCase().includes(searchTermAdmin.toLowerCase())
      );
      return matchName || matchEmail || matchTasks;
    });
  }, [admins, searchTermAdmin]);

  // =========================================================
  // 🔹 LOGIKA & HANDLERS MONITORING USER
  // =========================================================

  // Daftar seluruh unit/fakultas yang tersedia dari data riil
  const allAvailableUnits = useMemo(() => {
    const unitSet = new Set();
    userRequests.forEach((r) => {
      if (r.unit) unitSet.add(r.unit.trim());
    });
    userStockOpnames.forEach((s) => {
      if (s.unit) unitSet.add(s.unit.trim());
      else if (s.user?.unit) unitSet.add(s.user.unit.trim());
    });
    return Array.from(unitSet).filter(Boolean).sort();
  }, [userRequests, userStockOpnames]);

  // 1. Force Delete Pengajuan ATK (Superadmin - Semua Status)
  const handleForceDeleteRequest = async (req) => {
    const result = await Swal.fire({
      title: "Hapus Pengajuan (Force Delete)?",
      html: `
        <div style="text-align: left; font-size: 13px; line-height: 1.5;">
          <p style="margin: 0 0 10px 0; color: #1e293b;">
            Apakah Anda yakin ingin menghapus data pengajuan oleh <b>${req.nama_pemohon}</b>?
          </p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px;">
            <div>Unit / Fakultas: <b>${req.unit || "-"}</b></div>
            <div>Tahun Akademik: <b>${req.tahun_akademik || "-"}</b></div>
            <div>Status Saat Ini: <span style="font-weight: 700; color: #dc2626;">${formatStatus(req.status)}</span></div>
            <div>Total Nilai: <b>${formatRupiah(req.total_nilai || 0)}</b> (${req.total_jumlah_diajukan || (req.items ? req.items.length : 0)} item)</div>
          </div>
          <div style="background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; border-radius: 6px; padding: 8px 10px; font-size: 12px; font-weight: 600;">
            ⚠️ <b>Akses Superadmin:</b> Pengajuan di segala kondisi status (belum diproses, sedang diproses, maupun sebagian diklaim) akan dihapus secara permanen beserta data serah terima / klaim terkait. Tindakan ini tidak dapat dibatalkan.
          </div>
        </div>
      `,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Hapus Permanen",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      setDeletingId(req.id);
      const res = await api.delete(`/pengajuan/${req.id}?force=true`);
      const data = res.data;
      if (data.success === false) {
        throw new Error(data.message || "Gagal menghapus pengajuan");
      }
      setUserRequests((prev) => prev.filter((r) => r.id !== req.id));
      if (selectedUserRequest && selectedUserRequest.id === req.id) {
        setSelectedUserRequest(null);
      }

      Swal.fire({
        icon: "success",
        title: "Pengajuan Terhapus",
        text: "Data pengajuan berhasil dihapus dari sistem.",
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Gagal Menghapus",
        text: err.response?.data?.message || err.message || "Terjadi kesalahan saat menghapus pengajuan.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleVerifyRequest = async (req) => {
    const isAlreadyVerified = req.status === "diverifikasi_admin" || req.status === "diproses";
    if (isAlreadyVerified) {
      Swal.fire({
        icon: "info",
        title: "Sudah Diverifikasi",
        text: `Pengajuan #${req.id} milik ${req.nama_pemohon} sudah berada dalam status diverifikasi dan telah siap di antrean Approval Pengajuan.`,
      });
      return;
    }

    const isAlreadyApproved = req.status === "disetujui" || req.status === "selesai" || req.status === "sebagian_diklaim";
    if (isAlreadyApproved) {
      Swal.fire({
        icon: "info",
        title: "Sudah Disetujui",
        text: `Pengajuan #${req.id} sudah disetujui / diproses lebih lanjut (${formatStatus(req.status)}).`,
      });
      return;
    }

    const result = await Swal.fire({
      title: "Verifikasi Pengajuan?",
      html: `
        <div style="text-align: left; font-size: 13.5px; color: #334155; line-height: 1.5;">
          <p>Apakah Anda yakin ingin memverifikasi kelayakan data pengajuan ini?</p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; margin-top: 8px;">
            <div><strong>ID Pengajuan:</strong> #${req.id}</div>
            <div><strong>Pemohon:</strong> ${req.nama_pemohon}</div>
            <div><strong>Unit / Fakultas:</strong> ${req.unit || "-"}</div>
            <div><strong>Total Nilai:</strong> ${formatRupiah(req.total_nilai || 0)}</div>
          </div>
          <p style="margin-top: 10px; font-size: 12px; color: #0284c7;">
            💡 <em>Setelah diverifikasi, berkas akan diteruskan ke menu <strong>Approval Pengajuan</strong> untuk tahap persetujuan final anggaran.</em>
          </p>
        </div>
      `,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#16a34a",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Verifikasi",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      setVerifyingPengajuanId(req.id);
      const res = await api.patch(`/pengajuan/${req.id}/status`, {
        user_id: currentUser?.id || 1,
        status: "diverifikasi_admin",
      });

      if (res.data?.success !== false) {
        setUserRequests((prev) =>
          prev.map((r) =>
            r.id === req.id ? { ...r, status: "diverifikasi_admin" } : r
          )
        );

        Swal.fire({
          icon: "success",
          title: "Berhasil Diverifikasi",
          text: `Pengajuan #${req.id} milik ${req.nama_pemohon} berhasil diverifikasi dan siap diproses di menu Approval.`,
          timer: 2000,
          showConfirmButton: false,
        });
      } else {
        throw new Error(res.data?.message || "Gagal memverifikasi pengajuan.");
      }
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Gagal Verifikasi",
        text: err.response?.data?.message || err.message || "Terjadi kesalahan saat memverifikasi pengajuan.",
      });
    } finally {
      setVerifyingPengajuanId(null);
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case "diajukan": case "pending": return "badge-warning";
      case "diproses": case "diverifikasi_admin": case "verified": return "badge-info";
      case "disetujui": case "approved": return "badge-success";
      case "sebagian_diklaim": case "sebagian": return "badge-orange-premium";
      case "selesai": return "badge-green-premium";
      case "ditolak_admin": case "ditolak": case "rejected": return "badge-danger";
      case "direvisi": return "badge-secondary";
      default: return "badge-primary";
    }
  };

  const formatStatus = (status) => {
    if (!status) return "-";
    return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const renderItemClaimStatus = (item, reqStatus) => {
    const targetQty = item.jumlah_disetujui !== null ? Number(item.jumlah_disetujui) : Number(item.jumlah_diajukan || 0);

    if (targetQty <= 0) {
      return (
        <span style={{ color: "#94a3b8", fontSize: "12px", fontStyle: "italic" }}>
          Tidak Disetujui
        </span>
      );
    }

    let claimedQty = 0;
    if (item.is_claimed) {
      claimedQty = targetQty;
    } else if (reqStatus === "selesai") {
      claimedQty = targetQty;
    } else if (Number(item.jumlah_diambil_kumulatif) > 0 && Number(item.jumlah_diambil_kumulatif) < targetQty) {
      claimedQty = Number(item.jumlah_diambil_kumulatif);
    } else {
      claimedQty = 0;
    }

    let badgeText = "Belum Diklaim";
    let badgeStyle = {
      background: "#f1f5f9",
      color: "#64748b",
      border: "1px solid #cbd5e1",
    };
    let ratioColor = "#64748b";
    let icon = <FaClock size={10} />;

    if (claimedQty >= targetQty && targetQty > 0) {
      badgeText = "Sudah Diklaim";
      badgeStyle = {
        background: "#dcfce7",
        color: "#15803d",
        border: "1px solid #86efac",
      };
      ratioColor = "#15803d";
      icon = <FaCheckCircle size={10} />;
    } else if (claimedQty > 0 && claimedQty < targetQty) {
      badgeText = "Sebagian Diklaim";
      badgeStyle = {
        background: "#fef3c7",
        color: "#b45309",
        border: "1px solid #fde68a",
      };
      ratioColor = "#b45309";
      icon = <FaClock size={10} />;
    }

    const claimerName = item.claimed_by?.name || item.claimedBy?.name || null;
    const claimedAtFormatted = item.claimed_at ? new Date(item.claimed_at).toLocaleDateString("id-ID", {
      day: "numeric", month: "short", year: "numeric"
    }) : null;

    return (
      <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }}>
        <div style={{ fontSize: "13px", fontWeight: "800", color: ratioColor, letterSpacing: "0.01em" }}>
          {claimedQty} <span style={{ fontWeight: "400", color: "#94a3b8" }}>/</span> {targetQty}
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            padding: "2px 8px",
            borderRadius: "9999px",
            fontSize: "11px",
            fontWeight: "700",
            ...badgeStyle,
          }}
        >
          {icon} {badgeText}
        </span>
        {claimedAtFormatted && (
          <span
            style={{ fontSize: "10px", color: "#64748b", marginTop: "1px" }}
            title={claimerName ? `Diverifikasi klaim oleh: ${claimerName}` : undefined}
          >
            {claimedAtFormatted}
          </span>
        )}
      </div>
    );
  };

  // Filter Pengajuan ATK User
  const filteredUserRequests = useMemo(() => {
    return userRequests.filter((req) => {
      // 1. Filter Unit
      if (unitFilterPengajuan !== "all" && req.unit !== unitFilterPengajuan) {
        return false;
      }
      // 2. Filter Status
      if (statusFilterPengajuan !== "all") {
        const s = (req.status || "").toLowerCase();
        const f = statusFilterPengajuan.toLowerCase();
        if (f === "diajukan" && !["diajukan", "pending", "draft"].includes(s)) return false;
        if (f === "diproses" && !["diproses", "diverifikasi_admin", "proses"].includes(s)) return false;
        if (f === "disetujui" && !["disetujui", "approved"].includes(s)) return false;
        if (f === "sebagian_diklaim" && !s.includes("sebagian")) return false;
        if (f === "selesai" && !["selesai", "completed"].includes(s)) return false;
        if (f === "ditolak" && !["ditolak", "ditolak_admin", "rejected"].includes(s)) return false;
        if (f === "direvisi" && s !== "direvisi") return false;
        if (!["diajukan", "diproses", "disetujui", "sebagian_diklaim", "selesai", "ditolak", "direvisi"].includes(f) && s !== f) {
          return false;
        }
      }
      // 3. Search: nama pemohon, user email, unit, jabatan, atau nama barang diajukan
      if (searchPengajuan.trim()) {
        const q = searchPengajuan.toLowerCase().trim();
        const matchPemohon = (req.nama_pemohon || "").toLowerCase().includes(q) ||
                             (req.user?.name || "").toLowerCase().includes(q) ||
                             (req.user?.email || "").toLowerCase().includes(q);
        const matchUnit = (req.unit || "").toLowerCase().includes(q);
        const matchJabatan = (req.jabatan || "").toLowerCase().includes(q);
        const matchBarang = (req.items || []).some(
          (item) => (item.barang?.nama || "").toLowerCase().includes(q) || (item.barang?.kode || "").toLowerCase().includes(q)
        );
        if (!matchPemohon && !matchUnit && !matchJabatan && !matchBarang) {
          return false;
        }
      }
      return true;
    });
  }, [userRequests, unitFilterPengajuan, statusFilterPengajuan, searchPengajuan]);

  // Kelompokkan pengajuan per unit/fakultas
  const groupedUserRequests = useMemo(() => {
    const groups = {};
    filteredUserRequests.forEach((req) => {
      const u = req.unit ? req.unit.trim() : "Unit Lainnya";
      if (!groups[u]) {
        groups[u] = {
          unit: u,
          requests: [],
          totalNilai: 0,
          totalItems: 0,
        };
      }
      groups[u].requests.push(req);
      groups[u].totalNilai += Number(req.total_nilai || 0);
      groups[u].totalItems += Number(req.total_jumlah_diajukan || (req.items ? req.items.length : 0));
    });
    return Object.values(groups).sort((a, b) => a.unit.localeCompare(b.unit));
  }, [filteredUserRequests]);

  // Filter item Stock Opname
  const filteredStockOpnameItems = useMemo(() => {
    return userStockOpnames.filter((so) => {
      const unitName = (so.unit || so.user?.unit || "Unit Lainnya").trim();
      // 1. Unit filter
      if (unitFilterStockOpname !== "all" && unitName !== unitFilterStockOpname) {
        return false;
      }
      // 2. Status filter
      if (statusFilterStockOpname !== "all") {
        const s = (so.status || "").toLowerCase();
        if (statusFilterStockOpname === "pending" && s !== "pending") return false;
        if (statusFilterStockOpname === "verified" && s !== "verified") return false;
        if (statusFilterStockOpname === "approved" && s !== "approved") return false;
        if (statusFilterStockOpname === "rejected" && s !== "rejected" && s !== "ditolak") return false;
        if (statusFilterStockOpname === "selisih" && Number(so.selisih || 0) === 0) return false;
        if (statusFilterStockOpname === "sesuai" && Number(so.selisih || 0) !== 0) return false;
      }
      // 3. Pencarian
      if (searchStockOpname.trim()) {
        const q = searchStockOpname.toLowerCase().trim();
        const matchUnit = unitName.toLowerCase().includes(q);
        const matchUser = (so.user?.name || "").toLowerCase().includes(q) || (so.user?.email || "").toLowerCase().includes(q);
        const matchBarang = (so.barang?.nama || "").toLowerCase().includes(q) || (so.barang?.kode || "").toLowerCase().includes(q);
        if (!matchUnit && !matchUser && !matchBarang) return false;
      }
      return true;
    });
  }, [userStockOpnames, unitFilterStockOpname, statusFilterStockOpname, searchStockOpname]);

  // Kelompokkan Stock Opname per Unit (Parent Table)
  const unitStockOpnamesGrouped = useMemo(() => {
    const groups = {};

    filteredStockOpnameItems.forEach((so) => {
      const unitName = (so.unit || so.user?.unit || "Unit Lainnya").trim();
      if (!groups[unitName]) {
        groups[unitName] = {
          unit: unitName,
          items: [],
          usersMap: {},
          totalSelisihNet: 0,
          itemsWithSelisih: 0,
          latestDate: null,
        };
      }
      const grp = groups[unitName];
      grp.items.push(so);

      if (so.user) {
        grp.usersMap[so.user.id] = so.user.name || so.user.email;
      }

      const selisih = Number(so.selisih || 0);
      grp.totalSelisihNet += selisih;
      if (selisih !== 0) {
        grp.itemsWithSelisih++;
      }

      const d = parseSafeDate(so.created_at);
      if (!grp.latestDate || d > grp.latestDate) {
        grp.latestDate = d;
      }
    });

    return Object.values(groups).map((grp) => {
      const userNames = Object.values(grp.usersMap);
      const totalItems = grp.items.length;
      const pendingCount = grp.items.filter((i) => i.status === "pending").length;
      const verifiedCount = grp.items.filter((i) => i.status === "verified").length;
      const approvedCount = grp.items.filter((i) => i.status === "approved").length;
      const rejectedCount = grp.items.filter((i) => i.status === "rejected" || i.status === "ditolak").length;

      let overallStatus = "pending";
      let statusLabel = "Menunggu Verifikasi";
      let statusBadge = "badge-warning";

      if (approvedCount === totalItems) {
        overallStatus = "approved";
        statusLabel = "Semua Disetujui";
        statusBadge = "badge-success";
      } else if (verifiedCount + approvedCount === totalItems) {
        overallStatus = "verified";
        statusLabel = "Semua Terverifikasi";
        statusBadge = "badge-info";
      } else if (rejectedCount === totalItems) {
        overallStatus = "rejected";
        statusLabel = "Semua Ditolak";
        statusBadge = "badge-danger";
      } else if (verifiedCount > 0 || approvedCount > 0) {
        overallStatus = "partial";
        statusLabel = `${verifiedCount + approvedCount}/${totalItems} Terverifikasi`;
        statusBadge = "badge-info";
      }

      return {
        unit: grp.unit,
        userNames: userNames.length > 0 ? userNames.join(", ") : "Staf Unit",
        totalBarang: totalItems,
        totalSelisihNet: grp.totalSelisihNet,
        itemsWithSelisih: grp.itemsWithSelisih,
        overallStatus,
        statusLabel,
        statusBadge,
        waktuInput: grp.latestDate ? formatDateTimeIndo(grp.latestDate) : "-",
        items: grp.items,
        ids: grp.items.map((i) => i.id),
      };
    }).sort((a, b) => a.unit.localeCompare(b.unit));
  }, [filteredStockOpnameItems]);

  // Selected Unit Data for Child View Modal
  const selectedUnitOpname = useMemo(() => {
    if (!selectedUnitName) return null;
    return unitStockOpnamesGrouped.find((u) => u.unit === selectedUnitName) || null;
  }, [unitStockOpnamesGrouped, selectedUnitName]);

  // Filter barang di dalam Modal Detail Unit
  const modalDisplayItems = useMemo(() => {
    if (!selectedUnitOpname) return [];
    if (!searchItemInModal.trim()) return selectedUnitOpname.items;
    const q = searchItemInModal.toLowerCase().trim();
    return selectedUnitOpname.items.filter((i) => {
      const nama = (i.barang?.nama || "").toLowerCase();
      const kode = (i.barang?.kode || "").toLowerCase();
      const ket = (i.keterangan || "").toLowerCase();
      return nama.includes(q) || kode.includes(q) || ket.includes(q);
    });
  }, [selectedUnitOpname, searchItemInModal]);

  // Aksi Hapus Seluruh Opname Unit (Parent Action)
  const handleDeleteAllUnitOpname = async (unitGroup) => {
    const result = await Swal.fire({
      title: "Hapus Seluruh Opname Unit?",
      html: `
        <div style="text-align: left; font-size: 13.5px; line-height: 1.5;">
          <p>Anda akan menghapus seluruh <b>${unitGroup.totalBarang} laporan stock opname</b> milik <b>${unitGroup.unit}</b>.</p>
          <div style="background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; border-radius: 6px; padding: 8px 10px; font-size: 12px; font-weight: 600;">
            ⚠️ <b>Tindakan Permanen:</b> Seluruh batch laporan opname unit ini akan dihapus dari sistem.
          </div>
        </div>
      `,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Hapus Seluruhnya",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      const res = await api.delete("/stock-opname/bulk-delete", {
        data: { ids: unitGroup.ids },
      });
      if (res.data.success) {
        setUserStockOpnames((prev) => prev.filter((item) => !unitGroup.ids.includes(item.id)));
        if (selectedUnitName === unitGroup.unit) {
          setSelectedUnitName(null);
        }
        Swal.fire({
          icon: "success",
          title: "Opname Unit Terhapus",
          text: `Seluruh laporan stock opname milik ${unitGroup.unit} berhasil dihapus.`,
          timer: 1600,
          showConfirmButton: false,
        });
      }
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Gagal Menghapus",
        text: err.response?.data?.message || err.message || "Terjadi kesalahan saat menghapus laporan stock opname unit.",
      });
    }
  };

  // Aksi Verifikasi Item Stock Opname (Child Action)
  const handleVerifyStockOpnameItem = async (item) => {
    if (item.status === "verified") {
      Swal.fire({
        icon: "info",
        title: "Sudah Terverifikasi",
        text: `Laporan stock opname untuk ${item.barang?.nama || 'Barang'} sudah berstatus terverifikasi valid.`,
      });
      return;
    }

    const result = await Swal.fire({
      title: "Verifikasi Item Stock Opname?",
      html: `
        <div style="text-align: left; font-size: 13.5px; line-height: 1.5;">
          <p>Barang: <b>${item.barang?.nama || 'Barang'}</b></p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px;">
            <div>Stok Fisik: <b>${item.stok_fisik}</b> • Stok Sistem: <b>${item.stok_sistem}</b></div>
            <div>Selisih: <b style="color: ${item.selisih < 0 ? '#dc2626' : '#16a34a'};">${item.selisih === 0 ? '0 (Sesuai)' : item.selisih}</b></div>
            <div>Status Saat Ini: <b>${formatStatus(item.status)}</b></div>
          </div>
          <p style="font-size: 13px; color: #0284c7; margin: 0;">
            Aksi ini memvalidasi kecocokan data fisik dan sistem menjadi status <b>Terverifikasi</b>.
          </p>
        </div>
      `,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#16a34a",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Verifikasi",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      setProcessingItemId(item.id);
      const res = await api.patch(`/stock-opname/${item.id}/verify`, {
        stok_fisik: item.stok_fisik,
      });
      if (res.data?.success) {
        setUserStockOpnames((prev) =>
          prev.map((s) => (s.id === item.id ? { ...s, status: "verified", hasil_verifikasi: item.stok_fisik } : s))
        );
        Swal.fire({
          icon: "success",
          title: "Terverifikasi!",
          text: `Laporan stock opname ${item.barang?.nama || 'Barang'} berhasil diverifikasi.`,
          timer: 1600,
          showConfirmButton: false,
        });
      } else {
        throw new Error(res.data?.message || "Gagal memverifikasi item.");
      }
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Gagal Verifikasi",
        text: err.response?.data?.message || err.message || "Terjadi kesalahan saat memverifikasi item.",
      });
    } finally {
      setProcessingItemId(null);
    }
  };

  // Aksi Hapus Item Tunggal (Child Action)
  const handleDeleteSingleStockOpname = async (item) => {
    const result = await Swal.fire({
      title: "Hapus Item Stock Opname?",
      html: `Anda akan menghapus laporan stock opname untuk <b>${item.barang?.nama || 'Barang'}</b>.<br>Tindakan ini tidak dapat dibatalkan.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      setProcessingItemId(item.id);
      const res = await api.delete(`/stock-opname/${item.id}`);
      if (res.data.success) {
        setUserStockOpnames((prev) => prev.filter((s) => s.id !== item.id));
        setSelectedOpnameItemIds((prev) => prev.filter((id) => id !== item.id));
        Swal.fire({
          icon: "success",
          title: "Terhapus",
          text: "Item stock opname berhasil dihapus.",
          timer: 1400,
          showConfirmButton: false,
        });
      }
    } catch (err) {
      Swal.fire({ icon: "error", title: "Gagal Menghapus", text: err.response?.data?.message || err.message });
    } finally {
      setProcessingItemId(null);
    }
  };

  // Bulk Actions dalam Child View Modal
  const handleBulkAction = async (action) => {
    if (selectedOpnameItemIds.length === 0) return;

    let actionName = "Verifikasi";
    if (action === "approve") actionName = "Setujui (Approval Stok)";
    if (action === "reject") actionName = "Tolak";
    if (action === "reset") actionName = "Reset ke Pending";

    const result = await Swal.fire({
      title: `${actionName} ${selectedOpnameItemIds.length} Item?`,
      text: `Anda akan memproses ${selectedOpnameItemIds.length} item stock opname sekaligus.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: action === "reject" ? "#dc2626" : action === "reset" ? "#d97706" : "#16a34a",
      cancelButtonColor: "#64748b",
      confirmButtonText: `Ya, ${actionName}`,
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      setBulkProcessing(true);
      const res = await api.post("/stock-opname/bulk-verify", {
        ids: selectedOpnameItemIds,
        action: action,
      });

      if (res.data.success) {
        const newStatus = action === "approve" ? "approved" : action === "verify" ? "verified" : action === "reject" ? "rejected" : "pending";
        setUserStockOpnames((prev) =>
          prev.map((s) => (selectedOpnameItemIds.includes(s.id) ? { ...s, status: newStatus } : s))
        );
        setSelectedOpnameItemIds([]);
        Swal.fire({
          icon: "success",
          title: "Aksi Massal Berhasil",
          text: `${selectedOpnameItemIds.length} item berhasil diproses (${actionName}).`,
          timer: 1500,
          showConfirmButton: false,
        });
      }
    } catch (err) {
      Swal.fire({ icon: "error", title: "Gagal Aksi Massal", text: err.response?.data?.message || err.message });
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkDeleteItems = async () => {
    if (selectedOpnameItemIds.length === 0) return;

    const result = await Swal.fire({
      title: `Hapus ${selectedOpnameItemIds.length} Item Terpilih?`,
      html: `Anda akan menghapus secara permanen <b>${selectedOpnameItemIds.length} item stock opname</b> yang dipilih.<br><span style="color: #dc2626; font-size: 13px;">Tindakan ini tidak dapat dibatalkan.</span>`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Hapus Terpilih",
      cancelButtonText: "Batal",
    });

    if (!result.isConfirmed) return;

    try {
      setBulkProcessing(true);
      const res = await api.delete("/stock-opname/bulk-delete", {
        data: { ids: selectedOpnameItemIds },
      });
      if (res.data.success) {
        setUserStockOpnames((prev) => prev.filter((s) => !selectedOpnameItemIds.includes(s.id)));
        setSelectedOpnameItemIds([]);
        Swal.fire({
          icon: "success",
          title: "Item Terhapus",
          text: `${selectedOpnameItemIds.length} item stock opname berhasil dihapus.`,
          timer: 1500,
          showConfirmButton: false,
        });
      }
    } catch (err) {
      Swal.fire({ icon: "error", title: "Gagal Menghapus", text: err.response?.data?.message || err.message });
    } finally {
      setBulkProcessing(false);
    }
  };

  return (
    <div className="layout">
      <DesktopSidebarToggle isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />
      
      {/* SIDEBAR */}
      {isSidebarOpen && (
        <div className="sidebar-overlay open" onClick={() => setIsSidebarOpen(false)} />
      )}
      <aside className={`sidebar ${isSidebarOpen ? "open" : ""}`}>
        <SidebarLogo onClose={() => setIsSidebarOpen(false)} />

        <nav className="sidebar-menu">
          {sidebarMenus.map((m) => {
            const isActive = m.active || location.pathname === m.to;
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
              <div className="topbar-title">Monitoring Admin & User</div>
              <div className="topbar-sub">
                Selamat datang: {currentUser?.name || "Super Admin"}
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
          {/* SUB-NAVBAR TABS */}
          <div style={{
            display: "flex",
            gap: "8px",
            marginBottom: "24px",
            background: "#ffffff",
            padding: "8px",
            borderRadius: "12px",
            border: "1px solid #cbd5e1",
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
            width: "fit-content"
          }}>
            <button
              type="button"
              onClick={() => setActiveTab("admin")}
              style={{
                padding: "10px 22px",
                borderRadius: "8px",
                fontSize: "14px",
                fontWeight: activeTab === "admin" ? 700 : 600,
                border: "none",
                cursor: "pointer",
                display: "inline-block",
                transition: "all 0.2s ease",
                background: activeTab === "admin" ? "#005826" : "transparent",
                color: activeTab === "admin" ? "#ffffff" : "#64748b",
                boxShadow: activeTab === "admin" ? "0 4px 14px rgba(0, 88, 38, 0.35)" : "none",
                borderLeft: activeTab === "admin" ? "3.5px solid #d4af37" : "3.5px solid transparent"
              }}
            >
              Monitoring Admin
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("user")}
              style={{
                padding: "10px 22px",
                borderRadius: "8px",
                fontSize: "14px",
                fontWeight: activeTab === "user" ? 700 : 600,
                border: "none",
                cursor: "pointer",
                display: "inline-block",
                transition: "all 0.2s ease",
                background: activeTab === "user" ? "#005826" : "transparent",
                color: activeTab === "user" ? "#ffffff" : "#64748b",
                boxShadow: activeTab === "user" ? "0 4px 14px rgba(0, 88, 38, 0.35)" : "none",
                borderLeft: activeTab === "user" ? "3.5px solid #d4af37" : "3.5px solid transparent"
              }}
            >
              Monitoring User
            </button>
          </div>

          {/* =================================================== */}
          {/* TAB 1: MONITORING ADMIN */}
          {/* =================================================== */}
          {activeTab === "admin" && (
            <div className="card">
              <div className="card-title">Tabel Pemantauan Kinerja Admin</div>
              <p className="card-subtitle">
                Menampilkan tugas yang sudah dilakukan oleh setiap admin beserta tugas admin yang belum dilakukan.
              </p>

              {/* Filter controls */}
              <div style={{ display: "flex", gap: "12px", marginBottom: "24px", flexWrap: "wrap" }}>
                <input
                  type="text"
                  placeholder="Cari nama admin atau nama tugas..."
                  value={searchTermAdmin}
                  onChange={(e) => setSearchTermAdmin(e.target.value)}
                  style={{
                    padding: "10px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    width: "100%",
                    maxWidth: "400px",
                    fontSize: "13.5px",
                    boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
                    outline: "none"
                  }}
                />

                <select
                  value={filterTypeAdmin}
                  onChange={(e) => setFilterTypeAdmin(e.target.value)}
                  style={{
                    padding: "10px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    minWidth: "220px",
                    fontSize: "13.5px",
                    boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
                    outline: "none",
                    cursor: "pointer"
                  }}
                >
                  <option value="all">Semua Aktivitas Admin</option>
                  <option value="done">Aktivitas Sudah Dilakukan</option>
                  <option value="pending">Aktivitas Belum Dilakukan</option>
                </select>
              </div>

              {loadingAdmin ? (
                <p>Sedang memuat data admin...</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
                  {/* TABEL AKTIVITAS ADMIN (SUDAH DILAKUKAN) */}
                  {(filterTypeAdmin === "all" || filterTypeAdmin === "done") && (
                    <div>
                      <h3 style={{ margin: "0 0 12px 0", color: "#0f172a", fontSize: "16px", fontWeight: "700", borderLeft: "4px solid #16a34a", paddingLeft: "8px" }}>
                        Aktivitas Admin (Sudah Dilakukan)
                      </h3>
                      
                      {filteredAdminsCompleted.length === 0 ? (
                        <p style={{ color: "#64748b", fontStyle: "italic", fontSize: "13.5px", marginLeft: "12px" }}>
                          Tidak ada aktivitas admin selesai yang ditemukan.
                        </p>
                      ) : (
                        <div className="table-wrapper" style={{ overflowX: "auto", border: "1px solid #cbd5e1", borderRadius: "12px" }}>
                          <table style={{ minWidth: "750px", borderCollapse: "separate", borderSpacing: "0" }}>
                            <thead>
                              <tr>
                                <th style={{ width: "60px", padding: "16px", textAlign: "center", borderBottom: "2px solid #cbd5e1" }}>NO</th>
                                <th style={{ width: "280px", padding: "16px", borderBottom: "2px solid #cbd5e1" }}>ADMIN</th>
                                <th style={{ padding: "16px", borderBottom: "2px solid #cbd5e1" }}>TUGAS SUDAH DILAKUKAN</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredAdminsCompleted.map((admin, index) => (
                                <tr key={admin.id} style={{ verticalAlign: "middle", background: index % 2 === 0 ? "#ffffff" : "#f8fafc" }}>
                                  <td style={{ padding: "16px", textAlign: "center", fontWeight: "700", color: "#64748b", borderBottom: index === filteredAdminsCompleted.length - 1 ? "none" : "1px solid #cbd5e1" }}>
                                    {index + 1}
                                  </td>
                                  <td style={{ padding: "16px", borderBottom: index === filteredAdminsCompleted.length - 1 ? "none" : "1px solid #cbd5e1" }}>
                                    <div>
                                      <div style={{ fontWeight: "700", color: "#0f172a", fontSize: "14px" }}>{admin.name}</div>
                                      <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "1px" }}>{admin.email}</div>
                                    </div>
                                  </td>
                                  <td style={{ padding: "12px 16px", borderBottom: index === filteredAdminsCompleted.length - 1 ? "none" : "1px solid #cbd5e1" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                                      {admin.completedTasks.map((t, idx) => (
                                        <div key={idx} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
                                          <span className={`badge ${t.isRejected ? "badge-red-premium" : "badge-green-premium"}`}>
                                            {formatTugasName(t.tugas)} {t.count > 1 ? `(${t.count})` : ""}
                                          </span>
                                          <button
                                            onClick={() => setSelectedLogGroup(t)}
                                            style={{
                                              padding: "5px 12px",
                                              backgroundColor: "#0284c7",
                                              color: "#ffffff",
                                              border: "none",
                                              borderRadius: "6px",
                                              fontSize: "12px",
                                              fontWeight: "600",
                                              cursor: "pointer",
                                              boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
                                            }}
                                          >
                                            Lihat Detail ({t.count})
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TABEL AKTIVITAS ADMIN (BELUM DILAKUKAN) */}
                  {(filterTypeAdmin === "all" || filterTypeAdmin === "pending") && (
                    <div style={{ marginTop: filterTypeAdmin === "all" ? "16px" : "0" }}>
                      <h3 style={{ margin: "0 0 12px 0", color: "#0f172a", fontSize: "16px", fontWeight: "700", borderLeft: "4px solid #ea580c", paddingLeft: "8px" }}>
                        Aktivitas Admin (Belum Dilakukan)
                      </h3>
                      
                      {filteredAdminsPending.length === 0 ? (
                        <p style={{ color: "#16a34a", fontWeight: "600", fontSize: "13.5px", marginLeft: "12px" }}>
                          Luar biasa! Seluruh tugas admin telah dilaksanakan.
                        </p>
                      ) : (
                        <div className="table-wrapper" style={{ overflowX: "auto", border: "1px solid #cbd5e1", borderRadius: "12px" }}>
                          <table style={{ minWidth: "750px", borderCollapse: "separate", borderSpacing: "0" }}>
                            <thead>
                              <tr>
                                <th style={{ width: "60px", padding: "16px", textAlign: "center", borderBottom: "2px solid #cbd5e1" }}>NO</th>
                                <th style={{ width: "280px", padding: "16px", borderBottom: "2px solid #cbd5e1" }}>ADMIN</th>
                                <th style={{ padding: "16px", borderBottom: "2px solid #cbd5e1" }}>TUGAS BELUM DILAKUKAN</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredAdminsPending.map((admin, index) => (
                                <tr key={admin.id} style={{ verticalAlign: "middle", background: index % 2 === 0 ? "#ffffff" : "#f8fafc" }}>
                                  <td style={{ padding: "16px", textAlign: "center", fontWeight: "700", color: "#64748b", borderBottom: index === filteredAdminsPending.length - 1 ? "none" : "1px solid #cbd5e1" }}>
                                    {index + 1}
                                  </td>
                                  <td style={{ padding: "16px", borderBottom: index === filteredAdminsPending.length - 1 ? "none" : "1px solid #cbd5e1" }}>
                                    <div>
                                      <div style={{ fontWeight: "700", color: "#0f172a", fontSize: "14px" }}>{admin.name}</div>
                                      <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "1px" }}>{admin.email}</div>
                                    </div>
                                  </td>
                                  <td style={{ padding: "12px 16px", borderBottom: index === filteredAdminsPending.length - 1 ? "none" : "1px solid #cbd5e1" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                                      {admin.pendingTasks.map((t, idx) => (
                                        <div key={idx}>
                                          <span className="badge badge-orange-premium">
                                            {formatTugasName(t.tugas)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* =================================================== */}
          {/* TAB 2: MONITORING USER */}
          {/* =================================================== */}
          {activeTab === "user" && (
            <div>
              {/* SUMMARY STATS BAR */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "16px",
                  marginBottom: "20px",
                }}
              >
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "14px",
                    padding: "16px 20px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
                    display: "flex",
                    alignItems: "center",
                    gap: "14px",
                  }}
                >
                  <div
                    style={{
                      width: "44px",
                      height: "44px",
                      borderRadius: "10px",
                      background: "#eff6ff",
                      color: "#2563eb",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "18px",
                      flexShrink: 0,
                    }}
                  >
                    <FaBoxes />
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>
                      Total Pengajuan ATK
                    </div>
                    <div style={{ fontSize: "22px", fontWeight: "800", color: "#0f172a", marginTop: "2px" }}>
                      {userRequests.length}
                    </div>
                    <div style={{ fontSize: "11px", color: "#64748b" }}>
                      Dari {groupedUserRequests.length} unit / fakultas
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "14px",
                    padding: "16px 20px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
                    display: "flex",
                    alignItems: "center",
                    gap: "14px",
                  }}
                >
                  <div
                    style={{
                      width: "44px",
                      height: "44px",
                      borderRadius: "10px",
                      background: "#f0fdf4",
                      color: "#16a34a",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "18px",
                      flexShrink: 0,
                    }}
                  >
                    <FaBuilding />
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>
                      Opname Per Unit
                    </div>
                    <div style={{ fontSize: "22px", fontWeight: "800", color: "#16a34a", marginTop: "2px" }}>
                      {unitStockOpnamesGrouped.length}
                    </div>
                    <div style={{ fontSize: "11px", color: "#64748b" }}>
                      Total {userStockOpnames.length} barang diopname
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "14px",
                    padding: "16px 20px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
                    display: "flex",
                    alignItems: "center",
                    gap: "14px",
                  }}
                >
                  <div
                    style={{
                      width: "44px",
                      height: "44px",
                      borderRadius: "10px",
                      background: "#fff7ed",
                      color: "#ea580c",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "18px",
                      flexShrink: 0,
                    }}
                  >
                    <FaExclamationTriangle />
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>
                      Unit Ada Selisih Fisik
                    </div>
                    <div style={{ fontSize: "22px", fontWeight: "800", color: "#ea580c", marginTop: "2px" }}>
                      {unitStockOpnamesGrouped.filter((u) => u.itemsWithSelisih > 0).length}
                    </div>
                    <div style={{ fontSize: "11px", color: "#64748b" }}>
                      Perlu penyesuaian stok sistem
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 1: DAFTAR PENGAJUAN ATK USER */}
              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                  <div>
                    <div className="card-title" style={{ fontSize: "17px", fontWeight: 700 }}>
                      Daftar Pengajuan ATK User (Berbasis Unit / Fakultas)
                    </div>
                    <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "13px" }}>
                      Pengelompokan usulan ATK per unit/fakultas, pemantauan status proses, dan akses <b>Force Delete</b> Superadmin di seluruh status.
                    </p>
                  </div>
                </div>

                {/* FILTER CONTROLS PENGAJUAN */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                    gap: "12px",
                    padding: "16px",
                    background: "#f8fafc",
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    marginBottom: "20px",
                    alignItems: "flex-end",
                  }}
                >
                  {/* Filter 1: Dropdown Fakultas / Unit */}
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                      Fakultas / Unit:
                    </label>
                    <select
                      value={unitFilterPengajuan}
                      onChange={(e) => setUnitFilterPengajuan(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "13px",
                        background: "#ffffff",
                        outline: "none",
                        color: "#1e293b",
                        fontWeight: "500",
                      }}
                    >
                      <option value="all">Semua Unit / Fakultas ({allAvailableUnits.length})</option>
                      {allAvailableUnits.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Filter 2: Dropdown Status Pengajuan */}
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                      Status Pengajuan:
                    </label>
                    <select
                      value={statusFilterPengajuan}
                      onChange={(e) => setStatusFilterPengajuan(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "13px",
                        background: "#ffffff",
                        outline: "none",
                        color: "#1e293b",
                        fontWeight: "500",
                      }}
                    >
                      <option value="all">Semua Status</option>
                      <option value="diajukan">Belum Diproses / Diajukan</option>
                      <option value="diproses">Sedang Diproses (Diverifikasi)</option>
                      <option value="disetujui">Disetujui</option>
                      <option value="sebagian_diklaim">Sebagian Diklaim</option>
                      <option value="selesai">Selesai</option>
                      <option value="ditolak">Ditolak</option>
                      <option value="direvisi">Direvisi</option>
                    </select>
                  </div>

                  {/* Filter 3: Input Pencarian */}
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                      Cari Pemohon / Unit / Barang:
                    </label>
                    <div style={{ position: "relative" }}>
                      <input
                        type="text"
                        placeholder="Cari pemohon, unit, atau barang..."
                        value={searchPengajuan}
                        onChange={(e) => setSearchPengajuan(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "9px 12px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          fontSize: "13px",
                          background: "#ffffff",
                          outline: "none",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>
                  </div>

                  {/* Reset Filter Button */}
                  {(unitFilterPengajuan !== "all" || statusFilterPengajuan !== "all" || searchPengajuan.trim() !== "") && (
                    <div style={{ display: "flex", alignItems: "flex-end" }}>
                      <button
                        type="button"
                        onClick={() => {
                          setUnitFilterPengajuan("all");
                          setStatusFilterPengajuan("all");
                          setSearchPengajuan("");
                        }}
                        style={{
                          padding: "9px 14px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          background: "#f1f5f9",
                          color: "#475569",
                          fontSize: "13px",
                          fontWeight: 600,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <FaUndo size={11} /> Reset Filter
                      </button>
                    </div>
                  )}
                </div>

                {loadingUser ? (
                  <p style={{ padding: "16px", color: "#64748b" }}>Sedang memuat data pengajuan ATK...</p>
                ) : groupedUserRequests.length === 0 ? (
                  <div style={{ padding: "32px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "10px", border: "1px dashed #cbd5e1" }}>
                    Tidak ada data pengajuan ATK user yang sesuai filter.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                    {groupedUserRequests.map((group, grpIdx) => (
                      <div
                        key={group.unit}
                        style={{
                          border: "1px solid #e2e8f0",
                          borderRadius: "12px",
                          overflow: "hidden",
                          boxShadow: "0 2px 4px rgba(0,0,0,0.02)",
                        }}
                      >
                        {/* UNIT GROUP HEADER BAR */}
                        <div
                          style={{
                            padding: "12px 18px",
                            background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
                            borderBottom: "1px solid #e2e8f0",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: "10px",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <div
                              style={{
                                width: "32px",
                                height: "32px",
                                borderRadius: "8px",
                                background: "#005826",
                                color: "#ffffff",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: "14px",
                              }}
                            >
                              <FaBuilding />
                            </div>
                            <div>
                              <div style={{ fontSize: "14px", fontWeight: "800", color: "#0f172a" }}>
                                {group.unit}
                              </div>
                              <div style={{ fontSize: "11px", color: "#64748b" }}>
                                Unit Kerja #{grpIdx + 1} • {group.requests.length} Berkas Pengajuan
                              </div>
                            </div>
                          </div>

                          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                            <div style={{ textAlign: "right", fontSize: "12px" }}>
                              <span style={{ color: "#64748b" }}>Total Nilai Unit: </span>
                              <strong style={{ color: "#005826", fontSize: "13px" }}>{formatRupiah(group.totalNilai)}</strong>
                            </div>
                            <span
                              style={{
                                padding: "4px 10px",
                                borderRadius: "9999px",
                                background: "#e2e8f0",
                                color: "#334155",
                                fontSize: "11px",
                                fontWeight: "700",
                              }}
                            >
                              {group.totalItems} Total Item
                            </span>
                          </div>
                        </div>

                        {/* TABLE ROWS PER UNIT */}
                        <div className="table-wrapper" style={{ margin: 0, border: "none", borderRadius: 0 }}>
                          <table>
                            <thead>
                              <tr>
                                <th style={{ width: "50px", textAlign: "center" }}>No</th>
                                <th>Pemohon / Penanggung Jawab</th>
                                <th>Unit / Fakultas</th>
                                <th>Jabatan</th>
                                <th>Tahun Akademik</th>
                                <th>Total Nilai</th>
                                <th>Status</th>
                                <th style={{ width: "110px", textAlign: "center" }}>Detail</th>
                                <th style={{ width: "160px", textAlign: "center" }}>Aksi</th>
                              </tr>
                            </thead>
                            <tbody>
                              {group.requests.map((req, index) => (
                                <tr key={req.id}>
                                  <td style={{ textAlign: "center", fontWeight: "600", color: "#64748b" }}>
                                    {index + 1}
                                  </td>
                                  <td>
                                    <div style={{ fontWeight: "700", color: "#0f172a" }}>{req.nama_pemohon}</div>
                                    <div style={{ fontSize: "11px", color: "#64748b" }}>{req.user?.email || "-"}</div>
                                  </td>
                                  <td>
                                    <span style={{ padding: "4px 8px", background: "#f1f5f9", borderRadius: "6px", fontSize: "12px", fontWeight: "600", color: "#334155" }}>
                                      {req.unit || "-"}
                                    </span>
                                  </td>
                                  <td>{req.jabatan || "-"}</td>
                                  <td>{req.tahun_akademik || "-"}</td>
                                  <td>
                                    <strong style={{ color: "#0f172a" }}>{formatRupiah(req.total_nilai || 0)}</strong>
                                    <div style={{ fontSize: "11px", color: "#64748b" }}>
                                      {req.total_jumlah_diajukan || (req.items ? req.items.length : 0)} item diajukan
                                    </div>
                                  </td>
                                  <td>
                                    <span className={`badge ${getStatusBadgeClass(req.status)}`}>
                                      {formatStatus(req.status)}
                                    </span>
                                  </td>
                                  <td style={{ textAlign: "center" }}>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedUserRequest(req)}
                                      style={{
                                        padding: "6px 12px",
                                        background: "#0284c7",
                                        color: "#ffffff",
                                        border: "none",
                                        borderRadius: "6px",
                                        cursor: "pointer",
                                        fontSize: "12px",
                                        fontWeight: "600",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        boxShadow: "0 1px 2px rgba(2, 132, 199, 0.2)",
                                      }}
                                    >
                                      <FaEye size={12} /> Detail
                                    </button>
                                  </td>
                                  <td style={{ textAlign: "center" }}>
                                    <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                                      <button
                                        type="button"
                                        onClick={() => handleVerifyRequest(req)}
                                        disabled={
                                          verifyingPengajuanId === req.id ||
                                          req.status === "diverifikasi_admin" ||
                                          req.status === "disetujui" ||
                                          req.status === "selesai" ||
                                          req.status === "sebagian_diklaim"
                                        }
                                        style={{
                                          padding: "6px 11px",
                                          background:
                                            req.status === "diverifikasi_admin" || req.status === "disetujui" || req.status === "selesai" || req.status === "sebagian_diklaim"
                                              ? "#e2e8f0"
                                              : verifyingPengajuanId === req.id
                                              ? "#94a3b8"
                                              : "#16a34a",
                                          color:
                                            req.status === "diverifikasi_admin" || req.status === "disetujui" || req.status === "selesai" || req.status === "sebagian_diklaim"
                                              ? "#64748b"
                                              : "#ffffff",
                                          border: "none",
                                          borderRadius: "6px",
                                          cursor:
                                            verifyingPengajuanId === req.id ||
                                            req.status === "diverifikasi_admin" ||
                                            req.status === "disetujui" ||
                                            req.status === "selesai" ||
                                            req.status === "sebagian_diklaim"
                                              ? "not-allowed"
                                              : "pointer",
                                          fontSize: "12px",
                                          fontWeight: "600",
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: "5px",
                                          boxShadow:
                                            req.status === "diverifikasi_admin" || req.status === "disetujui" || req.status === "selesai" || req.status === "sebagian_diklaim"
                                              ? "none"
                                              : "0 1px 2px rgba(22, 163, 74, 0.25)",
                                        }}
                                        title={
                                          req.status === "diverifikasi_admin"
                                            ? "Sudah Diverifikasi (siap di antrean Approval)"
                                            : req.status === "disetujui" || req.status === "selesai"
                                            ? "Sudah Disetujui"
                                            : "Verifikasi kelayakan data pengajuan agar masuk antrean Approval"
                                        }
                                      >
                                        <FaCheck size={11} />{" "}
                                        {verifyingPengajuanId === req.id
                                          ? "..."
                                          : req.status === "diverifikasi_admin"
                                          ? "Terverifikasi"
                                          : req.status === "disetujui" || req.status === "selesai"
                                          ? "Disetujui"
                                          : "Verifikasi"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleForceDeleteRequest(req)}
                                        disabled={deletingId === req.id}
                                        style={{
                                          padding: "6px 10px",
                                          background: deletingId === req.id ? "#94a3b8" : "#dc2626",
                                          color: "#ffffff",
                                          border: "none",
                                          borderRadius: "6px",
                                          cursor: deletingId === req.id ? "not-allowed" : "pointer",
                                          fontSize: "12px",
                                          fontWeight: "600",
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: "4px",
                                          boxShadow: "0 1px 2px rgba(220, 38, 38, 0.2)",
                                        }}
                                        title="Force Delete: Hapus pengajuan di segala status alur kerja"
                                      >
                                        <FaTrash size={11} /> {deletingId === req.id ? "..." : "Hapus"}
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* CARD 2: DAFTAR LAPORAN STOCK OPNAME USER */}
              <div className="card" style={{ marginTop: "28px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                  <div>
                    <div className="card-title" style={{ fontSize: "17px", fontWeight: 700 }}>
                      Daftar Laporan Stock Opname User (Ringkasan Per Unit)
                    </div>
                    <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "13px" }}>
                      Tabel ringkasan batch stock opname per unit/fakultas. Klik <b>Lihat & Kelola Item</b> untuk verifikasi, setujui, tolak, atau kelola per item / massal.
                    </p>
                  </div>
                </div>

                {/* FILTER CONTROLS STOCK OPNAME */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                    gap: "14px",
                    padding: "16px",
                    background: "#f8fafc",
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    marginBottom: "20px",
                    alignItems: "flex-end",
                  }}
                >
                  {/* Filter 1: Dropdown Fakultas / Unit */}
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                      Fakultas / Unit:
                    </label>
                    <select
                      value={unitFilterStockOpname}
                      onChange={(e) => setUnitFilterStockOpname(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "13px",
                        background: "#ffffff",
                        outline: "none",
                        color: "#1e293b",
                        fontWeight: "500",
                      }}
                    >
                      <option value="all">Semua Unit / Fakultas ({allAvailableUnits.length})</option>
                      {allAvailableUnits.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Filter 2: Dropdown Status Opname */}
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                      Status Opname:
                    </label>
                    <select
                      value={statusFilterStockOpname}
                      onChange={(e) => setStatusFilterStockOpname(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "13px",
                        background: "#ffffff",
                        outline: "none",
                        color: "#1e293b",
                        fontWeight: "500",
                      }}
                    >
                      <option value="all">Semua Status Opname</option>
                      <option value="pending">Menunggu Verifikasi (Pending)</option>
                      <option value="verified">Terverifikasi</option>
                      <option value="approved">Disetujui (Approved)</option>
                      <option value="rejected">Ditolak</option>
                      <option value="selisih">Memiliki Selisih Stok</option>
                      <option value="sesuai">Sesuai Fisik (Tanpa Selisih)</option>
                    </select>
                  </div>

                  {/* Filter 3: Input Pencarian */}
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                      Cari Unit / Staf / Barang:
                    </label>
                    <input
                      type="text"
                      placeholder="Cari unit, staf, atau barang..."
                      value={searchStockOpname}
                      onChange={(e) => setSearchStockOpname(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "13px",
                        background: "#ffffff",
                        outline: "none",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  {/* Reset Filter Button */}
                  {(unitFilterStockOpname !== "all" ||
                    statusFilterStockOpname !== "all" ||
                    searchStockOpname.trim() !== "") && (
                    <div style={{ display: "flex", alignItems: "flex-end" }}>
                      <button
                        type="button"
                        onClick={() => {
                          setUnitFilterStockOpname("all");
                          setStatusFilterStockOpname("all");
                          setSearchStockOpname("");
                        }}
                        style={{
                          padding: "9px 14px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          background: "#f1f5f9",
                          color: "#475569",
                          fontSize: "13px",
                          fontWeight: 600,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <FaUndo size={11} /> Reset Filter
                      </button>
                    </div>
                  )}
                </div>

                {loadingUser ? (
                  <p style={{ padding: "16px", color: "#64748b" }}>Sedang memuat data stock opname...</p>
                ) : unitStockOpnamesGrouped.length === 0 ? (
                  <div style={{ padding: "32px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "10px", border: "1px dashed #cbd5e1" }}>
                    Tidak ada data laporan stock opname user yang sesuai filter.
                  </div>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th style={{ width: "50px", textAlign: "center" }}>No</th>
                          <th>Unit / Fakultas</th>
                          <th>Pemohon / Staf Input</th>
                          <th style={{ textAlign: "center" }}>Total Barang Diopname</th>
                          <th style={{ textAlign: "center" }}>Total Selisih</th>
                          <th>Status Verifikasi</th>
                          <th>Waktu Input</th>
                          <th style={{ width: "240px", textAlign: "center" }}>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {unitStockOpnamesGrouped.map((unitRow, index) => (
                          <tr key={unitRow.unit}>
                            <td style={{ textAlign: "center", fontWeight: "600", color: "#64748b" }}>
                              {index + 1}
                            </td>
                            <td>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <FaBuilding color="#005826" size={14} />
                                <strong style={{ color: "#0f172a", fontSize: "14px" }}>{unitRow.unit}</strong>
                              </div>
                            </td>
                            <td>
                              <div style={{ fontWeight: "600", color: "#1e293b" }}>{unitRow.userNames}</div>
                            </td>
                            <td style={{ textAlign: "center" }}>
                              <span style={{ fontWeight: 800, color: "#0284c7", fontSize: "14px" }}>
                                {unitRow.totalBarang}
                              </span>{" "}
                              <span style={{ fontSize: "12px", color: "#64748b" }}>barang</span>
                            </td>
                            <td style={{ textAlign: "center" }}>
                              {unitRow.itemsWithSelisih === 0 ? (
                                <span
                                  style={{
                                    display: "inline-block",
                                    padding: "4px 10px",
                                    borderRadius: "6px",
                                    background: "#f0fdf4",
                                    color: "#16a34a",
                                    fontSize: "12px",
                                    fontWeight: "700",
                                    border: "1px solid #bbf7d0",
                                  }}
                                >
                                  0 (Sesuai Fisik)
                                </span>
                              ) : (
                                <span
                                  style={{
                                    display: "inline-block",
                                    padding: "4px 10px",
                                    borderRadius: "6px",
                                    background: "#fef2f2",
                                    color: "#dc2626",
                                    fontSize: "12px",
                                    fontWeight: "700",
                                    border: "1px solid #fecaca",
                                  }}
                                >
                                  {unitRow.itemsWithSelisih} barang ({unitRow.totalSelisihNet > 0 ? `+${unitRow.totalSelisihNet}` : unitRow.totalSelisihNet})
                                </span>
                              )}
                            </td>
                            <td>
                              <span className={`badge ${unitRow.statusBadge}`}>
                                {unitRow.statusLabel}
                              </span>
                            </td>
                            <td style={{ fontSize: "12px", color: "#64748b" }}>
                              {unitRow.waktuInput}
                            </td>
                            <td style={{ textAlign: "center" }}>
                              <div style={{ display: "inline-flex", gap: "8px", alignItems: "center" }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedUnitName(unitRow.unit);
                                    setSelectedOpnameItemIds([]);
                                    setSearchItemInModal("");
                                  }}
                                  style={{
                                    padding: "6px 12px",
                                    background: "#0284c7",
                                    color: "#ffffff",
                                    border: "none",
                                    borderRadius: "6px",
                                    cursor: "pointer",
                                    fontSize: "12px",
                                    fontWeight: "600",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "5px",
                                    boxShadow: "0 1px 2px rgba(2, 132, 199, 0.2)",
                                  }}
                                >
                                  <FaEye size={12} /> Lihat & Kelola Item
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAllUnitOpname(unitRow)}
                                  style={{
                                    padding: "6px 10px",
                                    background: "#dc2626",
                                    color: "#ffffff",
                                    border: "none",
                                    borderRadius: "6px",
                                    cursor: "pointer",
                                    fontSize: "12px",
                                    fontWeight: "600",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    boxShadow: "0 1px 2px rgba(220, 38, 38, 0.2)",
                                  }}
                                  title="Hapus Seluruh Opname Unit"
                                >
                                  <FaTrash size={11} /> Hapus Seluruh Opname
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* ===================== MODAL DETAIL ADMIN ===================== */}
      {selectedLogGroup && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(15, 23, 42, 0.5)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: "16px"
        }}>
          <div style={{
            background: "#ffffff", borderRadius: "16px", width: "100%", maxWidth: "800px",
            maxHeight: "90vh", overflowY: "auto", boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)", border: "1px solid #e2e8f0"
          }}>
            <div style={{
              padding: "20px 24px", borderBottom: "1px solid #e2e8f0", display: "flex",
              alignItems: "center", justifyContent: "space-between", background: "#f8fafc",
              borderTopLeftRadius: "16px", borderTopRightRadius: "16px"
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "17px", color: "#0f172a", fontWeight: "700" }}>
                  Rincian Detail {formatTugasName(selectedLogGroup.tugas)} ({selectedLogGroup.count} Aktivitas)
                </h3>
                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                  Admin Pelaksana: <strong>{selectedLogGroup.adminName}</strong> ({selectedLogGroup.adminEmail})
                </div>
              </div>
              <button
                onClick={() => setSelectedLogGroup(null)}
                style={{ background: "transparent", border: "none", fontSize: "20px", cursor: "pointer", color: "#64748b", fontWeight: "700" }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "24px" }}>
              {selectedLogGroup.logs.map((logItem, logIdx) => {
                const currentRelatedRequest = logItem.reqId ? allRequestsAdmin.find((r) => r.id === logItem.reqId) : null;
                const currentRelatedSO = logItem.soId ? allStockOpnamesAdmin.find((s) => s.id === logItem.soId) : null;

                return (
                  <div key={logItem.logId} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {selectedLogGroup.count > 1 && (
                      <div style={{ fontSize: "13px", fontWeight: "700", color: "#0284c7" }}>
                        Aktivitas ke-{selectedLogGroup.count - logIdx} • Waktu: {logItem.dateTimeStr}
                      </div>
                    )}

                    {(selectedLogGroup.tugas === "verifikasi_pengajuan" || selectedLogGroup.tugas === "tolak_pengajuan") && (
                      <div>
                        {currentRelatedRequest ? (
                          <div style={{
                            background: "#ffffff", border: "1px solid #e2e8f0",
                            borderLeft: `4px solid ${logItem.isRejected ? "#dc2626" : "#0284c7"}`,
                            borderRadius: "12px", padding: "20px 24px", boxShadow: "0 2px 8px rgba(0,0,0,0.04)"
                          }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", paddingBottom: "10px", borderBottom: "1px solid #f1f5f9", flexWrap: "wrap", gap: "10px" }}>
                              <div>
                                <div style={{ fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>{currentRelatedRequest.nama_pemohon}</div>
                                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                                  Jabatan: <b>{currentRelatedRequest.jabatan || "-"}</b> • Fakultas: <b>{currentRelatedRequest.unit || "-"}</b> • Tanggal: <b>{logItem.dateTimeStr}</b>
                                </div>
                              </div>
                              <span style={{
                                padding: "4px 14px", borderRadius: "9999px", fontSize: "12px", fontWeight: "700",
                                backgroundColor: logItem.isRejected ? "#ef4444" : "#3b82f6", color: "#ffffff"
                              }}>
                                {currentRelatedRequest.status ? String(currentRelatedRequest.status).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "-"}
                              </span>
                            </div>

                            <div style={{ overflowX: "auto", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                              <table style={{ width: "100%", fontSize: "13px", borderCollapse: "collapse" }}>
                                <thead>
                                  <tr style={{ background: "linear-gradient(135deg, #0f3854, #1e3a5f)", color: "#ffffff" }}>
                                    <th style={{ padding: "10px 14px", textAlign: "left", fontSize: "12px", fontWeight: 700 }}>BARANG</th>
                                    <th style={{ padding: "10px 14px", textAlign: "left", fontSize: "12px", fontWeight: 700 }}>SATUAN</th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", fontSize: "12px", fontWeight: 700 }}>KEBUTUHAN</th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", fontSize: "12px", fontWeight: 700 }}>SISA STOK</th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", fontSize: "12px", fontWeight: 700 }}>DIAJUKAN</th>
                                    <th style={{ padding: "10px 14px", textAlign: "center", fontSize: "12px", fontWeight: 700 }}>DISETUJUI</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(currentRelatedRequest.items || []).map((item, idx) => (
                                    <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9", background: idx % 2 === 0 ? "#ffffff" : "#f8fafc" }}>
                                      <td style={{ padding: "10px 14px", fontWeight: 600, color: "#0f172a" }}>{item.barang?.nama || "Barang"}</td>
                                      <td style={{ padding: "10px 14px", color: "#64748b" }}>{item.barang?.satuan || "pcs"}</td>
                                      <td style={{ padding: "10px 14px", textAlign: "center" }}>{item.kebutuhan_total}</td>
                                      <td style={{ padding: "10px 14px", textAlign: "center" }}>{item.sisa_stok}</td>
                                      <td style={{ padding: "10px 14px", textAlign: "center", fontWeight: 700, color: "#2563eb" }}>{item.jumlah_diajukan}</td>
                                      <td style={{ padding: "10px 14px", textAlign: "center", fontWeight: 700, color: item.jumlah_disetujui === 0 ? "#ef4444" : "#10b981" }}>
                                        {item.jumlah_disetujui ?? item.jumlah_diajukan}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            {currentRelatedRequest.catatan_admin && (
                              <div style={{ marginTop: "14px", padding: "12px", background: logItem.isRejected ? "#fef2f2" : "#f0fdf4", border: logItem.isRejected ? "1px solid #fecaca" : "1px solid #bbf7d0", borderRadius: "8px", fontSize: "13px" }}>
                                <strong style={{ color: logItem.isRejected ? "#dc2626" : "#15803d" }}>Catatan Verifikasi Admin:</strong>
                                <p style={{ margin: "4px 0 0 0", color: "#334155" }}>{currentRelatedRequest.catatan_admin}</p>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div style={{ padding: "16px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "13px", color: "#64748b" }}>
                            Log Aksi #{logItem.logId}: "{logItem.rawDescription}" • Waktu: {logItem.dateTimeStr}
                          </div>
                        )}
                      </div>
                    )}

                    {selectedLogGroup.tugas === "stock_opname_verify" && (
                      <div style={{ padding: "16px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                        {currentRelatedSO ? (
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", fontSize: "13px" }}>
                            <div><strong>Pelapor / User:</strong> {currentRelatedSO.user?.name} ({currentRelatedSO.user?.email})</div>
                            <div><strong>Barang:</strong> {currentRelatedSO.barang?.nama}</div>
                            <div><strong>Stok Fisik:</strong> {currentRelatedSO.stok_fisik}</div>
                            <div><strong>Stok Sistem:</strong> {currentRelatedSO.stok_sistem}</div>
                            <div>
                              <strong>Selisih Stok:</strong>{" "}
                              <span style={{ color: currentRelatedSO.selisih < 0 ? "#dc2626" : "#16a34a", fontWeight: "700" }}>{currentRelatedSO.selisih}</span>
                            </div>
                            <div><strong>Status Verifikasi:</strong> <span style={{ fontWeight: "700", color: "#16a34a" }}>{formatStatus(currentRelatedSO.status)}</span></div>
                            <div><strong>Waktu:</strong> {logItem.dateTimeStr}</div>
                          </div>
                        ) : (
                          <div style={{ fontSize: "13px", color: "#64748b" }}>Log Aksi #{logItem.logId}: "{logItem.rawDescription}" • Waktu: {logItem.dateTimeStr}</div>
                        )}
                      </div>
                    )}

                    {(selectedLogGroup.tugas === "barang_create" || selectedLogGroup.tugas === "atur_periode") && (
                      <div style={{ padding: "16px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "13.5px" }}>
                        <strong>Aksi:</strong> {logItem.rawDescription}
                        <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>Waktu: {logItem.dateTimeStr}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ padding: "16px 24px", borderTop: "1px solid #e2e8f0", textAlign: "right", background: "#f8fafc", borderBottomLeftRadius: "16px", borderBottomRightRadius: "16px" }}>
              <button
                onClick={() => setSelectedLogGroup(null)}
                style={{ padding: "8px 18px", background: "#64748b", color: "#ffffff", border: "none", borderRadius: "8px", cursor: "pointer", fontSize: "13px", fontWeight: "600" }}
              >
                Tutup Modal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL DETAIL USER ===================== */}
      {selectedUserRequest && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: "16px"
        }}>
          <div style={{
            background: "#ffffff", borderRadius: "16px", width: "100%", maxWidth: "1050px",
            maxHeight: "90vh", display: "flex", flexDirection: "column",
            boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)", border: "1px solid #e2e8f0", overflow: "hidden"
          }}>
            {/* FIXED HEADER */}
            <div style={{
              padding: "18px 24px", borderBottom: "1px solid #e2e8f0",
              display: "flex", alignItems: "center", justifyContent: "space-between",
              background: "#f8fafc", flexShrink: 0
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "17px", color: "#0f172a", fontWeight: "800" }}>
                  Detail Item Pengajuan #{selectedUserRequest.id}
                </h3>
                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "3px" }}>
                  Pemohon: <strong>{selectedUserRequest.nama_pemohon}</strong> • Unit: <strong>{selectedUserRequest.unit || "-"}</strong> • Tahun: <strong>{selectedUserRequest.tahun_akademik || "-"}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserRequest(null)}
                style={{
                  background: "#f1f5f9",
                  border: "none",
                  width: "34px",
                  height: "34px",
                  borderRadius: "8px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "16px",
                  cursor: "pointer",
                  color: "#64748b",
                  fontWeight: "700",
                }}
                title="Tutup Modal (✕)"
              >
                ✕
              </button>
            </div>

            {/* SCROLLABLE BODY */}
            <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1 }}>
              <div style={{
                display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: "12px", marginBottom: "16px", fontSize: "13px",
                background: "#f8fafc", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e2e8f0"
              }}>
                <div><span style={{ color: "#64748b" }}>Pemohon:</span> <strong>{selectedUserRequest.nama_pemohon}</strong></div>
                <div><span style={{ color: "#64748b" }}>Jabatan:</span> <strong>{selectedUserRequest.jabatan || "-"}</strong></div>
                <div><span style={{ color: "#64748b" }}>Unit / Fakultas:</span> <strong>{selectedUserRequest.unit}</strong></div>
                <div><span style={{ color: "#64748b" }}>Tahun Akademik:</span> <strong>{selectedUserRequest.tahun_akademik}</strong></div>
              </div>

              <div className="table-wrapper" style={{ margin: 0, border: "1px solid #e2e8f0", borderRadius: "8px" }}>
                <table style={{ minWidth: "100%" }}>
                  <thead>
                    <tr>
                      <th style={{ padding: "12px 14px", textAlign: "left" }}>Nama Barang</th>
                      <th style={{ padding: "12px 14px", textAlign: "center", width: "80px" }}>Keb. Total</th>
                      <th style={{ padding: "12px 14px", textAlign: "center", width: "80px" }}>Sisa Stok</th>
                      <th style={{ padding: "12px 14px", textAlign: "center", width: "80px" }}>Diajukan</th>
                      <th style={{ padding: "12px 14px", textAlign: "center", width: "85px" }}>Disetujui</th>
                      <th style={{ padding: "12px 14px", textAlign: "center", minWidth: "150px", background: "#f8fafc" }}>Status Klaim</th>
                      <th style={{ padding: "12px 14px", textAlign: "right", width: "120px" }}>Harga Satuan</th>
                      <th style={{ padding: "12px 14px", textAlign: "right", width: "130px" }}>Subtotal</th>
                      <th style={{ padding: "12px 14px", textAlign: "left" }}>Catatan Revisi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedUserRequest.items || []).map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div style={{ fontWeight: "700", color: "#0f172a" }}>{item.barang?.nama || "Barang Terhapus"}</div>
                          <div style={{ fontSize: "11px", color: "#64748b" }}>Satuan: {item.barang?.satuan || "pcs"}</div>
                        </td>
                        <td style={{ textAlign: "center" }}>{item.kebutuhan_total}</td>
                        <td style={{ textAlign: "center" }}>{item.sisa_stok}</td>
                        <td style={{ textAlign: "center" }}><strong>{item.jumlah_diajukan}</strong></td>
                        <td style={{ textAlign: "center" }}>
                          {item.jumlah_disetujui !== null ? (
                            <strong style={{ color: "#16a34a" }}>{item.jumlah_disetujui}</strong>
                          ) : (
                            <span style={{ color: "#94a3b8" }}>-</span>
                          )}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          {renderItemClaimStatus(item, selectedUserRequest.status)}
                        </td>
                        <td style={{ textAlign: "right" }}>{formatRupiah(item.harga_satuan)}</td>
                        <td style={{ textAlign: "right" }}><strong>{formatRupiah(item.subtotal)}</strong></td>
                        <td>
                          {item.catatan_revisi ? (
                            <span style={{ color: "#dc2626", fontSize: "12px" }}>{item.catatan_revisi}</span>
                          ) : (
                            <span style={{ color: "#94a3b8", fontSize: "12px" }}>-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* FIXED STICKY FOOTER */}
            <div style={{
              padding: "14px 24px",
              borderTop: "1px solid #e2e8f0",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "#f8fafc",
              flexShrink: 0,
              gap: "12px",
              flexWrap: "wrap",
            }}>
              <div style={{ fontSize: "13px", color: "#64748b", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <span>Status: <span className={`badge ${getStatusBadgeClass(selectedUserRequest.status)}`}>{formatStatus(selectedUserRequest.status)}</span></span>
                <span>•</span>
                <span>Total Barang: <strong>{(selectedUserRequest.items || []).length} Item</strong></span>
                <span>•</span>
                <span>
                  Tuntas Diklaim: <strong style={{ color: "#16a34a" }}>
                    {(selectedUserRequest.items || []).filter(i => {
                      const t = i.jumlah_disetujui !== null ? Number(i.jumlah_disetujui) : Number(i.jumlah_diajukan || 0);
                      return i.is_claimed || (selectedUserRequest.status === "selesai" && t > 0);
                    }).length} Item
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserRequest(null)}
                style={{
                  padding: "8px 20px",
                  background: "#64748b",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "8px",
                  cursor: "pointer",
                  fontWeight: "600",
                  fontSize: "13px",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL DETAIL ITEM STOCK OPNAME PER UNIT (CHILD VIEW) ===================== */}
      {selectedUnitOpname && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              width: "100%",
              maxWidth: "1050px",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              border: "1px solid #e2e8f0",
              overflow: "hidden",
            }}
          >
            {/* MODAL HEADER */}
            <div
              style={{
                padding: "18px 24px",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "#f8fafc",
                flexWrap: "wrap",
                gap: "12px",
                flexShrink: 0,
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <FaBuilding color="#005826" size={16} />
                  <h3 style={{ margin: 0, fontSize: "18px", color: "#0f172a", fontWeight: "800" }}>
                    Detail Item Stock Opname: {selectedUnitOpname.unit}
                  </h3>
                </div>
                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "3px" }}>
                  Staf Pelapor: <strong>{selectedUnitOpname.userNames}</strong> • Total <strong>{selectedUnitOpname.totalBarang}</strong> Barang Terdata • Input Terakhir: {selectedUnitOpname.waktuInput}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedUnitName(null);
                  setSelectedOpnameItemIds([]);
                  setSearchItemInModal("");
                }}
                style={{
                  background: "#f1f5f9",
                  border: "none",
                  width: "34px",
                  height: "34px",
                  borderRadius: "8px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "16px",
                  cursor: "pointer",
                  color: "#64748b",
                  fontWeight: "700",
                }}
                title="Tutup Modal (✕)"
              >
                ✕
              </button>
            </div>

            {/* MODAL TOOLBAR & BULK ACTIONS */}
            <div
              style={{
                padding: "12px 24px",
                background: "#f1f5f9",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "12px",
                flexShrink: 0,
              }}
            >
              {/* Search Inside Modal */}
              <div style={{ flex: "1", minWidth: "240px", maxWidth: "380px" }}>
                <input
                  type="text"
                  placeholder="Filter nama atau kode barang..."
                  value={searchItemInModal}
                  onChange={(e) => setSearchItemInModal(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    background: "#ffffff",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Bulk Action Controls */}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "13px",
                    fontWeight: "600",
                    color: "#334155",
                    cursor: "pointer",
                    userSelect: "none",
                    marginRight: "6px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={
                      modalDisplayItems.length > 0 &&
                      modalDisplayItems.every((i) => selectedOpnameItemIds.includes(i.id))
                    }
                    onChange={() => {
                      const allIds = modalDisplayItems.map((i) => i.id);
                      const isAll = allIds.every((id) => selectedOpnameItemIds.includes(id));
                      if (isAll) {
                        setSelectedOpnameItemIds((prev) => prev.filter((id) => !allIds.includes(id)));
                      } else {
                        setSelectedOpnameItemIds((prev) => Array.from(new Set([...prev, ...allIds])));
                      }
                    }}
                    style={{ cursor: "pointer", width: "16px", height: "16px" }}
                  />
                  Pilih Semua ({modalDisplayItems.length})
                </label>

                {selectedOpnameItemIds.length > 0 && (
                  <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                    <span
                      style={{
                        padding: "4px 8px",
                        background: "#0284c7",
                        color: "#ffffff",
                        borderRadius: "6px",
                        fontSize: "12px",
                        fontWeight: "700",
                      }}
                    >
                      {selectedOpnameItemIds.length} dipilih
                    </span>

                    <button
                      type="button"
                      disabled={bulkProcessing}
                      onClick={() => handleBulkAction("verify")}
                      style={{
                        padding: "6px 11px",
                        background: "#16a34a",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "6px",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: bulkProcessing ? "not-allowed" : "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        boxShadow: "0 1px 2px rgba(22, 163, 74, 0.25)",
                      }}
                      title="Tandai verifikasi valid untuk item terpilih"
                    >
                      <FaCheckDouble size={12} /> Verifikasi Terpilih
                    </button>

                    <button
                      type="button"
                      disabled={bulkProcessing}
                      onClick={handleBulkDeleteItems}
                      style={{
                        padding: "6px 10px",
                        background: "#dc2626",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "6px",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: bulkProcessing ? "not-allowed" : "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                      }}
                      title="Hapus massal item stock opname terpilih"
                    >
                      <FaTrash size={11} /> Hapus Terpilih
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* MODAL TABLE CONTENT */}
            <div style={{ overflowY: "auto", flex: "1", padding: "0" }}>
              {modalDisplayItems.length === 0 ? (
                <div style={{ padding: "40px", textAlign: "center", color: "#64748b", fontStyle: "italic" }}>
                  Tidak ada item barang stock opname yang sesuai dengan pencarian.
                </div>
              ) : (
                <div className="table-wrapper" style={{ margin: 0, border: "none", borderRadius: 0 }}>
                  <table style={{ minWidth: "100%" }}>
                    <thead>
                      <tr>
                        <th style={{ width: "40px", textAlign: "center" }}>
                          <input
                            type="checkbox"
                            checked={
                              modalDisplayItems.length > 0 &&
                              modalDisplayItems.every((i) => selectedOpnameItemIds.includes(i.id))
                            }
                            onChange={() => {
                              const allIds = modalDisplayItems.map((i) => i.id);
                              const isAll = allIds.every((id) => selectedOpnameItemIds.includes(id));
                              if (isAll) {
                                setSelectedOpnameItemIds((prev) => prev.filter((id) => !allIds.includes(id)));
                              } else {
                                setSelectedOpnameItemIds((prev) => Array.from(new Set([...prev, ...allIds])));
                              }
                            }}
                            style={{ cursor: "pointer" }}
                          />
                        </th>
                        <th>Nama Barang</th>
                        <th style={{ textAlign: "center" }}>Satuan</th>
                        <th style={{ textAlign: "center" }}>Stok Fisik</th>
                        <th style={{ textAlign: "center" }}>Stok Sistem</th>
                        <th style={{ textAlign: "center" }}>Selisih</th>
                        <th>Status</th>
                        <th style={{ width: "230px", textAlign: "center" }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modalDisplayItems.map((item) => {
                        const isSelected = selectedOpnameItemIds.includes(item.id);
                        const isBusy = processingItemId === item.id || bulkProcessing;

                        return (
                          <tr
                            key={item.id}
                            style={{
                              background: isSelected ? "#f0f9ff" : "transparent",
                              transition: "background 0.15s",
                            }}
                          >
                            <td style={{ textAlign: "center" }}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {
                                  setSelectedOpnameItemIds((prev) =>
                                    prev.includes(item.id)
                                      ? prev.filter((id) => id !== item.id)
                                      : [...prev, item.id]
                                  );
                                }}
                                style={{ cursor: "pointer", width: "16px", height: "16px" }}
                              />
                            </td>
                            <td>
                              <div style={{ fontWeight: "700", color: "#0f172a" }}>
                                {item.barang?.nama || "Barang Terhapus"}
                              </div>
                              <div style={{ fontSize: "11px", color: "#64748b" }}>
                                {item.barang?.kode ? `Kode: ${item.barang.kode}` : ""}
                                {item.keterangan ? ` • ${item.keterangan}` : ""}
                              </div>
                            </td>
                            <td style={{ textAlign: "center", color: "#64748b", fontSize: "12px", fontWeight: "600" }}>
                              {item.satuan || item.barang?.satuan || "pcs"}
                            </td>
                            <td style={{ textAlign: "center" }}>
                              <strong style={{ fontSize: "13.5px", color: "#0f172a" }}>{item.stok_fisik}</strong>
                            </td>
                            <td style={{ textAlign: "center", color: "#475569" }}>
                              {item.stok_sistem}
                            </td>
                            <td style={{ textAlign: "center" }}>
                              {item.selisih === 0 ? (
                                <span style={{ color: "#16a34a", fontWeight: "700" }}>0</span>
                              ) : item.selisih < 0 ? (
                                <span style={{ color: "#dc2626", fontWeight: "700" }}>{item.selisih}</span>
                              ) : (
                                <span style={{ color: "#d97706", fontWeight: "700" }}>+{item.selisih}</span>
                              )}
                            </td>
                            <td>
                              <span className={`badge ${getStatusBadgeClass(item.status)}`}>
                                {formatStatus(item.status)}
                              </span>
                            </td>
                            <td style={{ textAlign: "center" }}>
                              <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                                <button
                                  type="button"
                                  disabled={isBusy || item.status === "verified"}
                                  onClick={() => handleVerifyStockOpnameItem(item)}
                                  style={{
                                    padding: "5px 11px",
                                    background: item.status === "verified" ? "#e2e8f0" : isBusy ? "#94a3b8" : "#16a34a",
                                    color: item.status === "verified" ? "#64748b" : "#ffffff",
                                    border: "none",
                                    borderRadius: "6px",
                                    cursor: item.status === "verified" || isBusy ? "not-allowed" : "pointer",
                                    fontSize: "11.5px",
                                    fontWeight: "600",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    boxShadow: item.status === "verified" ? "none" : "0 1px 2px rgba(22, 163, 74, 0.2)",
                                  }}
                                  title={item.status === "verified" ? "Item sudah terverifikasi valid" : "Verifikasi kecocokan stok fisik & sistem"}
                                >
                                  <FaCheckCircle size={11} /> {item.status === "verified" ? "Terverifikasi" : "Verifikasi"}
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteSingleStockOpname(item)}
                                  style={{
                                    padding: "5px 8px",
                                    background: isBusy ? "#94a3b8" : "#f1f5f9",
                                    color: isBusy ? "#ffffff" : "#dc2626",
                                    border: "1px solid #fecaca",
                                    borderRadius: "6px",
                                    cursor: isBusy ? "not-allowed" : "pointer",
                                    fontSize: "11.5px",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                  }}
                                  title="Hapus item stock opname ini"
                                >
                                  <FaTrash size={11} /> Hapus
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

            {/* MODAL FOOTER */}
            <div
              style={{
                padding: "14px 24px",
                borderTop: "1px solid #e2e8f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "#f8fafc",
                flexShrink: 0,
              }}
            >
              <div style={{ fontSize: "12px", color: "#64748b" }}>
                Menampilkan <strong>{modalDisplayItems.length}</strong> dari <strong>{selectedUnitOpname.items.length}</strong> barang opname unit
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedUnitName(null);
                  setSelectedOpnameItemIds([]);
                  setSearchItemInModal("");
                }}
                style={{
                  padding: "8px 18px",
                  background: "#64748b",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "8px",
                  cursor: "pointer",
                  fontWeight: "600",
                  fontSize: "13px",
                }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .badge {
          display: inline-block;
          padding: 6px 12px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 700;
          text-align: center;
          box-shadow: 0 1px 2px rgba(0,0,0,0.02);
        }
        .badge-green-premium { background-color: #f0fdf4; color: #16a34a; border: 1px solid #bbf7d0; }
        .badge-red-premium { background-color: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
        .badge-orange-premium { background-color: #fff7ed; color: #ea580c; border: 1px solid #fed7aa; }
        .badge-warning { background-color: #fef3c7; color: #d97706; }
        .badge-info { background-color: #eff6ff; color: #2563eb; }
        .badge-success { background-color: #f0fdf4; color: #16a34a; }
        .badge-danger { background-color: #fef2f2; color: #dc2626; }
        .badge-secondary { background-color: #f1f5f9; color: #475569; }
      `}</style>
    </div>
  );
}
