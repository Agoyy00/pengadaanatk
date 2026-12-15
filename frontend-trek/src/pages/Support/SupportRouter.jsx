import { useEffect, useState } from "react";
import Support from "./Support";
import AdminSupport from "../Admin/AdminSupport";
import UserSupport from "../User/UserSupport";

const normalizeRole = (role) =>
  String(role || "")
    .toLowerCase()
    .replace(/[\s_]+/g, "");

export default function SupportRouter() {
  const [role] = useState(() => {
    try {
      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        const user = JSON.parse(storedUser);
        return normalizeRole(user?.role);
      }
    } catch {
      // fallback
    }
    return "";
  });

  if (role === "user") {
    return <UserSupport />;
  }

  if (role === "admin") {
    return <AdminSupport />;
  }

  return <Support />;
}
