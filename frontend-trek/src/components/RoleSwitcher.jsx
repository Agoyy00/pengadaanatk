import React from "react";
import { setSimulatedRole } from "../utils/auth";

export default function RoleSwitcher() {
  const storedUser = localStorage.getItem("user");
  const currentUser = storedUser ? JSON.parse(storedUser) : null;

  if (!currentUser) return null;

  const baseRole = (currentUser.baseRole || (currentUser.role_id === 1 ? "superadmin" : currentUser.role) || "").toLowerCase();
  const simulatedRole = localStorage.getItem("simulated_role") || currentUser.simulatedRole || null;
  const activeRole = (simulatedRole || currentUser.role || baseRole || "").toLowerCase();
  const email = (currentUser.email || "").toLowerCase();

  // Cek apakah akun dasarnya adalah Super Admin
  const isSuperAdmin =
    baseRole === "superadmin" ||
    currentUser.role_id === 1 ||
    email.startsWith("superadmin");

  const formatRole = (r) => {
    if (!r) return "-";
    if (r === "superadmin") return "Superadmin";
    if (r === "admin") return "Admin";
    if (r === "user") return "User";
    return r.charAt(0).toUpperCase() + r.slice(1);
  };

  const handleRoleChange = (e) => {
    const newRole = e.target.value;
    setSimulatedRole(newRole);

    if (newRole === "superadmin") {
      window.location.assign("/dashboardsuperadmin");
    } else if (newRole === "admin") {
      window.location.assign("/dashboardadmin");
    } else {
      window.location.assign("/dashboarduser");
    }
  };

  // Jika bukan Super Admin, tampilkan pill statis biasa
  if (!isSuperAdmin) {
    return <span className="role-pill">{formatRole(activeRole)}</span>;
  }

  // Jika Super Admin, tampilkan dropdown pill interaktif tersinkronisasi
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <select
        className="role-select-pill"
        value={activeRole}
        onChange={handleRoleChange}
        title="Klik untuk mengubah role aktif Anda"
      >
        <option value="superadmin">Superadmin</option>
        <option value="admin">Admin</option>
        <option value="user">User</option>
      </select>
      {simulatedRole && simulatedRole !== "superadmin" && (
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            color: "#b45309",
            background: "#fef3c7",
            border: "1px solid #fde68a",
            borderRadius: 6,
            padding: "2px 6px",
            lineHeight: 1.2,
          }}
          title="Mode Simulasi Role Aktif"
        >
          Simulasi
        </span>
      )}
    </div>
  );
}
