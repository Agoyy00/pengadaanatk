import DesktopSidebarToggle from '../../components/DesktopSidebarToggle';
import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  FaSearch,
  FaTimes,
  FaCheck,
  FaUserPlus,
  FaBuilding,
  FaExclamationTriangle,
  FaUsers,
  FaTrashAlt,
  FaShieldAlt,
  FaUserShield,
  FaUserCog,
  FaUser
} from "react-icons/fa";
import Swal from "sweetalert2";
import "../../css/User.css";
import "../../css/layout.css";
import "../../css/LdapSearch.css";
import RoleSwitcher from "../../components/RoleSwitcher";
import SidebarLogo from "../../components/SidebarLogo";
import useSupportUnread from "../../hooks/useSupportUnread";
import api from "../../api";

export default function TambahUser() {
  const navigate = useNavigate();
  const location = useLocation();
  const { supportUnreadCount } = useSupportUnread("superadmin");

  // ========================================
  // STATE (FORM)
  // ========================================
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [role, setRole] = useState("user");
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // ========================================
  // STATE (TABLE & FILTER)
  // ========================================
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [tableSearch, setTableSearch] = useState("");
  const [tableRoleFilter, setTableRoleFilter] = useState("all");

  const searchRef = useRef(null);
  const debounceRef = useRef(null);
  const dropdownRef = useRef(null);

  // ========================================
  // CLOSE DROPDOWN ON OUTSIDE CLICK
  // ========================================
  useEffect(() => {
    function handleClickOutside(e) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target) &&
        searchRef.current &&
        !searchRef.current.contains(e.target)
      ) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // ========================================
  // LDAP SEARCH (DEBOUNCED)
  // ========================================
  const searchLdap = useCallback(async (query) => {
    if (query.length < 3) {
      setSearchResults([]);
      setShowDropdown(false);
      setSearchError("");
      return;
    }

    setIsSearching(true);
    setSearchError("");
    setShowDropdown(true);

    try {
      const res = await api.get(`/ldap/search-users?query=${encodeURIComponent(query)}`);
      const data = res.data;

      setSearchResults(data.data || []);
      if ((data.data || []).length === 0) {
        setSearchError("");
      }
    } catch (err) {
      const msg = err.response?.data?.message || "Gagal menghubungi server LDAP.";
      setSearchError(msg);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  const handleSearchInput = (e) => {
    const val = e.target.value;
    setSearchQuery(val);
    setSelectedUser(null);
    setMessage("");
    setErrorMsg("");

    // Clear previous debounce
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (val.length < 3) {
      setSearchResults([]);
      setShowDropdown(false);
      setSearchError("");
      return;
    }

    // Debounce 400ms
    debounceRef.current = setTimeout(() => {
      searchLdap(val);
    }, 400);
  };

  // ========================================
  // SELECT USER FROM DROPDOWN
  // ========================================
  const handleSelectUser = (ldapUser) => {
    if (ldapUser.is_registered) {
      setErrorMsg(`User "${ldapUser.username}" (${ldapUser.email}) sudah terdaftar di sistem.`);
      return;
    }

    setSelectedUser(ldapUser);
    setShowDropdown(false);
    setSearchQuery(ldapUser.username);
    setSearchResults([]);
    setSearchError("");
    setErrorMsg("");
    setMessage("");

    // Cek duplikasi di tabel lokal
    const alreadyInTable = users.some(
      (u) => u.email?.toLowerCase() === ldapUser.email?.toLowerCase()
    );
    if (alreadyInTable) {
      setErrorMsg(`User "${ldapUser.username}" sudah terdaftar di sistem.`);
    }
  };

  // ========================================
  // RESET SELECTION / INPUT
  // ========================================
  const handleReset = () => {
    setSelectedUser(null);
    setSearchQuery("");
    setSearchResults([]);
    setShowDropdown(false);
    setSearchError("");
    setMessage("");
    setErrorMsg("");
  };

  // ========================================
  // SUBMIT (SAVE USER)
  // ========================================
  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");
    setErrorMsg("");

    let usernameToSave = "";
    let nameToSave = "";
    let emailToSave = "";
    let isFromLdap = false;

    if (selectedUser) {
      usernameToSave = selectedUser.username;
      nameToSave = selectedUser.name;
      emailToSave = selectedUser.email;
      isFromLdap = true;
    } else {
      let cleanInput = searchQuery.trim().toLowerCase();
      if (cleanInput.includes("@")) {
        cleanInput = cleanInput.split("@")[0];
      }
      if (!cleanInput) {
        setErrorMsg("Username tidak boleh kosong.");
        return;
      }
      usernameToSave = cleanInput;
      emailToSave = cleanInput + "@yarsi.ac.id";
      nameToSave = ucwords(cleanInput.replace(/\./g, " "));
      isFromLdap = false;
    }

    // Check duplicate
    const finalEmail = emailToSave.toLowerCase();
    const alreadyInTable = users.some(
      (u) => u.email?.toLowerCase() === finalEmail
    );
    if (alreadyInTable) {
      setErrorMsg(`User "${usernameToSave}" sudah terdaftar di sistem ATK.`);
      return;
    }

    setIsSaving(true);

    try {
      const res = await api.post("/users", {
        username: usernameToSave,
        name: nameToSave,
        email: emailToSave,
        role: role,
        from_ldap_search: isFromLdap,
      });

      const data = res.data;

      if (!data.success && !data.user) {
        setErrorMsg(data.message || "Gagal menambahkan user.");
        return;
      }

      const userName = data.user?.name || nameToSave || usernameToSave;
      Swal.fire({
        icon: "success",
        title: "User Berhasil Ditambahkan",
        html: `Akun <strong>${userName}</strong> telah didaftarkan sebagai <strong>${formatRole(role)}</strong>.`,
        timer: 2000,
        showConfirmButton: false
      });

      handleReset();
      await loadUsers();
    } catch (err) {
      if (err.response?.status === 401) {
        setErrorMsg("Sesi login habis. Silakan Log Out dan masuk kembali.");
      } else {
        setErrorMsg(err.response?.data?.message || "Terjadi kesalahan saat menyimpan user.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  // ========================================
  // LOAD USERS TABLE
  // ========================================
  async function loadUsers() {
    setLoadingUsers(true);
    try {
      const res = await api.get("/users");
      setUsers(res.data || []);
    } catch (err) {
      console.error("Gagal memuat user:", err);
    } finally {
      setLoadingUsers(false);
    }
  }

  // ========================================
  // DELETE USER (WITH SWEETALERT)
  // ========================================
  async function deleteUser(user) {
    const roleName = user.role?.name || user.role || "";
    if (roleName === "superadmin") {
      Swal.fire({
        icon: "error",
        title: "Tidak Dapat Dihapus",
        text: "Akun Super Admin utama tidak boleh dihapus dari sistem."
      });
      return;
    }

    const result = await Swal.fire({
      title: "Hapus Pengguna?",
      html: `Apakah Anda yakin ingin menghapus akun <strong>${user.name}</strong> (${user.email})?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Ya, Hapus User",
      cancelButtonText: "Batal",
      reverseButtons: true
    });

    if (!result.isConfirmed) return;

    try {
      const res = await api.delete(`/users/${user.id}`);
      if (!res.data?.success) {
        Swal.fire("Gagal", res.data?.message || "Gagal menghapus user", "error");
        return;
      }

      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      Swal.fire({
        icon: "success",
        title: "User Dihapus",
        text: `Akun ${user.name} berhasil dihapus dari sistem.`,
        timer: 1500,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire("Error", "Terjadi kesalahan saat menghapus user.", "error");
    }
  }

  // ========================================
  // HELPERS & FILTER
  // ========================================
  const formatRole = (roleName) => {
    if (!roleName) return "-";
    return roleName
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const ucwords = (str) => {
    return (str + "").replace(/^(.)|\s+(.)/g, function ($1) {
      return $1.toUpperCase();
    });
  };

  const getInitials = (name) => {
    if (!name) return "?";
    return name
      .split(" ")
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("");
  };

  const getRoleBadgeClass = (roleName) => {
    const r = (roleName || "").toLowerCase();
    if (r.includes("superadmin") || r.includes("super")) return "role-superadmin";
    if (r.includes("admin")) return "role-admin";
    return "role-user";
  };

  const getAvatarRoleClass = (roleName) => {
    const r = (roleName || "").toLowerCase();
    if (r.includes("superadmin") || r.includes("super")) return "avatar-superadmin";
    if (r.includes("admin")) return "avatar-admin";
    return "avatar-user";
  };

  const getRoleIcon = (roleName) => {
    const r = (roleName || "").toLowerCase();
    if (r.includes("superadmin") || r.includes("super")) return <FaUserShield style={{ fontSize: 11 }} />;
    if (r.includes("admin")) return <FaUserCog style={{ fontSize: 11 }} />;
    return <FaUser style={{ fontSize: 10 }} />;
  };

  // Urutkan: Superadmin (1) -> Admin (2) -> User (3), lalu Nama ASC
  const filteredUsers = useMemo(() => {
    const list = users.filter((u) => {
      const q = tableSearch.toLowerCase();
      const matchSearch =
        (u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q);

      const userRole = (u.role?.name || u.role || "").toLowerCase();
      const matchRole =
        tableRoleFilter === "all" ||
        (tableRoleFilter === "superadmin" && userRole.includes("super")) ||
        (tableRoleFilter === "admin" && userRole === "admin") ||
        (tableRoleFilter === "user" && userRole === "user");

      return matchSearch && matchRole;
    });

    const getRank = (u) => {
      const r = (u.role?.name || u.role || "").toLowerCase();
      if (r.includes("super")) return 1;
      if (r.includes("admin")) return 2;
      return 3;
    };

    return list.sort((a, b) => {
      const rankA = getRank(a);
      const rankB = getRank(b);
      if (rankA !== rankB) return rankA - rankB;
      return (a.name || "").localeCompare(b.name || "");
    });
  }, [users, tableSearch, tableRoleFilter]);

  useEffect(() => {
    loadUsers();
  }, []);

  // ========================================
  // SIDEBAR
  // ========================================
  const sidebarMenus = useMemo(() => {
     return [
        { label: "Dashboard Super Admin", to: "/dashboardsuperadmin",},
        { label: "Monitoring Admin & User", to: "/superadmin/monitoring" },
        { label: "Data ATK User", to: "/superadmin/data-atk-user" },
        { label: "Master Data", to: "/superadmin/master-data" },
        { label: "Data Barang", to: "/superadmin/data-barang" },
        { label: "Grafik Belanja", to: "/superadmin/grafik-belanja" },
        { label: "Approval Pengajuan", to: "/approval" },
        { label: "Klaim Barang User", to: "/klaim-barang" },
        { label: "Monitoring Stok Real", to: "/monitoring-stok-real" },
        { label: "Tambah & Kelola User", to: "/tambahuser", active: true },
        { label: "Atur Periode", to: "/periode" },
        { label: "Daftar Barang ATK", to: "/superadmin/daftar-barang" },
        { label: "Stock Opname Barang", to: "/stock-opname" },
        { label: "Support", to: "/support" },
      ];
  }, []);

  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);

  // ========================================
  // RENDER
  // ========================================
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

      {/* MAIN */}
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
              <div className="topbar-title">Tambah & Kelola User</div>
              <div className="topbar-sub">
                Super Admin dapat menambahkan akun dan mengelola hak akses sistem ATK.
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
          {/* ===== FORM CARD ===== */}
          <div className="card" style={{ maxWidth: 640 }}>
            <div className="card-title" style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{
                background: "linear-gradient(135deg, #005826, #16a34a)",
                color: "#fff",
                width: 36,
                height: 36,
                borderRadius: 10,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 16
              }}>
                <FaUserPlus />
              </div>
              <div>
                <span style={{ fontSize: 18, fontWeight: 700 }}>Form Tambah User</span>
                <div className="card-subtitle" style={{ margin: 0, marginTop: 2 }}>
                  Cari atau ketik username akun LDAP kampus yang akan didaftarkan ke sistem.
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} style={{ marginTop: 20 }}>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 18,
                }}
              >
                {/* 1. INPUT USERNAME / PENCARIAN LDAP */}
                <div className="form-group2">
                  <label style={{ fontSize: 13, fontWeight: 600, color: '#374151', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>Username / Email Kampus (LDAP)</span>
                    <span style={{ color: '#dc2626' }}>*</span>
                  </label>

                  <div className="ldap-search-input-wrapper" ref={searchRef}>
                    <input
                      id="ldap-search-input"
                      type="text"
                      className="input-text"
                      style={{ paddingLeft: 40, paddingRight: 40 }}
                      placeholder="Ketik username, NIP, atau nama user..."
                      value={searchQuery}
                      onChange={handleSearchInput}
                      onFocus={() => {
                        if (searchResults.length > 0 || isSearching || searchError) {
                          setShowDropdown(true);
                        }
                      }}
                      autoComplete="off"
                    />
                    <FaSearch className="ldap-search-icon" style={{ left: 14 }} />
                    {isSearching && <div className="ldap-input-spinner" />}
                    {searchQuery && !isSearching && (
                      <button
                        type="button"
                        className="ldap-search-clear"
                        onClick={handleReset}
                        title="Bersihkan input"
                      >
                        <FaTimes />
                      </button>
                    )}

                    {/* DROPDOWN HASIL LDAP */}
                    {showDropdown && (
                      <div className="ldap-dropdown" ref={dropdownRef}>
                        {/* Loading State */}
                        {isSearching && (
                          <div className="ldap-dropdown-state">
                            <div className="ldap-spinner" />
                            <span className="state-text">Mencari di direktori LDAP kampus...</span>
                          </div>
                        )}

                        {/* Error State */}
                        {!isSearching && searchError && (
                          <div className="ldap-dropdown-state">
                            <span className="state-icon">⚠️</span>
                            <span className="state-text error">{searchError}</span>
                          </div>
                        )}

                        {/* Empty State */}
                        {!isSearching && !searchError && searchResults.length === 0 && searchQuery.length >= 3 && (
                          <div className="ldap-dropdown-state">
                            <span className="state-icon">🔍</span>
                            <span className="state-text">User "{searchQuery}" tidak ditemukan di LDAP.</span>
                          </div>
                        )}

                        {/* Results List */}
                        {!isSearching && searchResults.map((ldapUser, idx) => (
                          <div
                            key={`${ldapUser.username}-${idx}`}
                            className={`ldap-dropdown-item ${ldapUser.is_registered ? "is-registered" : ""}`}
                            onClick={() => handleSelectUser(ldapUser)}
                            title={ldapUser.is_registered ? "Akun ini sudah terdaftar di sistem" : `Pilih ${ldapUser.name}`}
                          >
                            <div className="ldap-avatar">
                              {ldapUser.photo ? (
                                <img src={ldapUser.photo} alt={ldapUser.name} />
                              ) : (
                                getInitials(ldapUser.name)
                              )}
                            </div>
                            <div className="ldap-item-info">
                              <div className="ldap-item-name">{ldapUser.name}</div>
                              <div className="ldap-item-email">{ldapUser.email} &bull; ({ldapUser.username})</div>
                              {ldapUser.department && ldapUser.department !== "-" && (
                                <div className="ldap-item-dept">
                                  <FaBuilding /> {ldapUser.department}
                                </div>
                              )}
                            </div>
                            {ldapUser.is_registered ? (
                              <span className="ldap-item-badge registered">
                                Terdaftar
                              </span>
                            ) : (
                              <span style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: "#005826",
                                background: "#f0fdf4",
                                border: "1px solid #bbf7d0",
                                padding: "4px 10px",
                                borderRadius: 20
                              }}>
                                Pilih
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {selectedUser ? (
                    <div style={{
                      fontSize: 12.5,
                      color: '#15803d',
                      marginTop: 6,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      background: '#f0fdf4',
                      padding: '8px 14px',
                      borderRadius: 10,
                      border: '1px solid #bbf7d0'
                    }}>
                      <div style={{
                        width: 24,
                        height: 24,
                        borderRadius: 6,
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: '#005826',
                        color: '#fff',
                        fontSize: 10,
                        fontWeight: 700,
                        flexShrink: 0
                      }}>
                        {selectedUser.photo ? (
                          <img src={selectedUser.photo} alt={selectedUser.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          getInitials(selectedUser.name)
                        )}
                      </div>
                      <span>Terpilih: <strong>{selectedUser.name}</strong> ({selectedUser.email})</span>
                      <FaCheck style={{ color: '#16a34a', marginLeft: 'auto' }} />
                    </div>
                  ) : (
                    <p style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
                      *Ketik minimal 3 karakter untuk rekomendasi LDAP kampus atau langsung masukkan username.
                    </p>
                  )}
                </div>

                {/* 2. PILIHAN ROLE */}
                <div className="form-group">
                  <label style={{ fontSize: 13, fontWeight: 600, color: '#374151', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>Role / Hak Akses di Sistem</span>
                    <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <select
                    className="select-input"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    style={{ width: "100%" }}
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                    <option value="superadmin">Super Admin</option>
                  </select>
                </div>

                {/* 3. TOMBOL SIMPAN */}
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isSaving}
                  style={{
                    background: "linear-gradient(135deg, #005826, #16a34a)",
                    color: "#ffffff",
                    padding: "12px 20px",
                    fontWeight: 700,
                    borderRadius: 12,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    marginTop: 4,
                    boxShadow: "0 4px 14px rgba(0, 88, 38, 0.25)"
                  }}
                >
                  {isSaving ? (
                    <>
                      <div className="ldap-spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                      Menyimpan...
                    </>
                  ) : (
                    "Simpan User"
                  )}
                </button>

                {/* ALERTS */}
                {message && (
                  <div style={{
                    color: "#15803d",
                    background: "#f0fdf4",
                    border: "1px solid #bbf7d0",
                    padding: "10px 14px",
                    borderRadius: 10,
                    fontSize: 13,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 8
                  }}>
                    {message}
                  </div>
                )}
                {errorMsg && (
                  <div style={{
                    color: "#dc2626",
                    background: "#fef2f2",
                    border: "1px solid #fecaca",
                    padding: "10px 14px",
                    borderRadius: 10,
                    fontSize: 13,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 8
                  }}>
                    <FaExclamationTriangle /> {errorMsg}
                  </div>
                )}
              </div>
            </form>
          </div>

          {/* ===== DAFTAR USER TABLE (MODERN & TERURUT) ===== */}
          <div className="user-management-card">
            <div className="user-card-header">
              <div className="user-card-title-group">
                <div className="user-card-title">
                  <span>Daftar Pengguna Sistem</span>
                  <span className="user-count-badge">
                    {filteredUsers.length} User
                  </span>
                </div>
                <div className="user-card-sub">
                  Daftar akun diurutkan berdasarkan hierarki: Super Admin &rarr; Admin &rarr; User.
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="user-filter-bar">
                <div className="user-search-filter">
                  <FaSearch className="filter-icon" />
                  <input
                    type="text"
                    placeholder="Cari nama atau email..."
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                  />
                </div>

                <select
                  className="user-role-filter-select"
                  value={tableRoleFilter}
                  onChange={(e) => setTableRoleFilter(e.target.value)}
                >
                  <option value="all">Semua Role</option>
                  <option value="superadmin">Super Admin</option>
                  <option value="admin">Admin</option>
                  <option value="user">User</option>
                </select>
              </div>
            </div>

            {loadingUsers ? (
              <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                <div className="ldap-spinner" style={{ margin: "0 auto 12px auto" }} />
                Memuat daftar pengguna...
              </div>
            ) : (
              <div className="modern-table-container">
                <table className="modern-user-table">
                  <thead>
                    <tr>
                      <th style={{ width: "38%" }}>Pengguna</th>
                      <th style={{ width: "34%" }}>Email Kampus</th>
                      <th style={{ width: "16%" }}>Role Akses</th>
                      <th style={{ width: "12%", textAlign: "center" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan="4">
                          <div className="empty-table-state">
                            <FaUsers className="empty-icon" />
                            <p>Tidak ada data user yang sesuai.</p>
                            <span style={{ fontSize: 12.5, color: '#94a3b8' }}>
                              Coba ubah kata kunci pencarian atau filter role.
                            </span>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        const roleName = u.role?.name || u.role || "";
                        const isSuperAdmin = roleName === "superadmin";
                        const userPhoto = u.photo || u.avatar_url || null;

                        return (
                          <tr key={u.id}>
                            {/* User Identity Column */}
                            <td>
                              <div className="user-identity-cell">
                                <div className={`user-table-avatar ${getAvatarRoleClass(roleName)}`}>
                                  {userPhoto ? (
                                    <img src={userPhoto} alt={u.name} />
                                  ) : (
                                    getInitials(u.name)
                                  )}
                                </div>
                                <div>
                                  <div className="user-name-text">{u.name}</div>
                                  <div className="user-sub-email">
                                    @{u.email?.split("@")[0] || "-"}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Email Column */}
                            <td>
                              <span style={{ color: "#334155", fontWeight: 500 }}>
                                {u.email}
                              </span>
                            </td>

                            {/* Role Badge Column */}
                            <td>
                              <span className={`role-pill-modern ${getRoleBadgeClass(roleName)}`}>
                                <span className="role-dot" />
                                {getRoleIcon(roleName)}
                                {formatRole(roleName)}
                              </span>
                            </td>

                            {/* Action Column */}
                            <td style={{ textAlign: "center" }}>
                              {isSuperAdmin ? (
                                <span className="protected-badge" title="Super Admin tidak boleh dihapus">
                                  <FaShieldAlt style={{ color: "#7c3aed" }} />
                                  Protected
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-delete-modern"
                                  onClick={() => deleteUser(u)}
                                  title={`Hapus user ${u.name}`}
                                >
                                  <FaTrashAlt />
                                  Hapus
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}