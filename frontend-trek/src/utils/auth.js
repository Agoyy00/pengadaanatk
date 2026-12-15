// frontend-trek/src/utils/auth.js
const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

export const INACTIVITY_TIMEOUT_MS = 3 * 60 * 60 * 1000; // 3 Jam (10.800.000 ms)

/**
 * Inisialisasi dan verifikasi higienitas sesi saat aplikasi dimuat pertama kali.
 * Jika 'Ingat Saya' tidak aktif DAN 'sessionStorage' kosong (artinya tab/browser sempat ditutup),
 * maka sesi langsung dibersihkan agar user dipaksa login ulang.
 */
export function initSession() {
  const rememberMe = localStorage.getItem("remember_me") === "true";
  const sessionActive = sessionStorage.getItem("session_active") === "true";
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");

  if (token) {
    if (!rememberMe && !sessionActive) {
      // User menutup browser/tab tanpa mencentang 'Ingat Saya' -> Bersihkan sesi
      clearAuthStorage();
      return false;
    }

    // Jika tanpa 'Ingat Saya', cek apakah waktu inaktivitas sudah melampaui 3 jam
    if (!rememberMe) {
      const lastActivity = Number(
        sessionStorage.getItem("last_activity_time") ||
        localStorage.getItem("last_activity_time") ||
        Date.now()
      );

      if (Date.now() - lastActivity >= INACTIVITY_TIMEOUT_MS) {
        clearAuthStorage();
        return false;
      }
    }
  }

  return true;
}

/**
 * Simpan data autentikasi saat login berhasil.
 */
export function saveAuthSession(token, user, rememberMe) {
  if (rememberMe) {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
    localStorage.setItem("remember_me", "true");
    localStorage.removeItem("last_activity_time");
    sessionStorage.removeItem("session_active");
  } else {
    // Sesi tanpa Ingat Saya
    const now = Date.now().toString();
    sessionStorage.setItem("token", token);
    sessionStorage.setItem("user", JSON.stringify(user));
    sessionStorage.setItem("session_active", "true");
    sessionStorage.setItem("last_activity_time", now);

    // Sinkronkan ke localStorage untuk kompatibilitas komponen yang membaca langsung
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
    localStorage.setItem("remember_me", "false");
    localStorage.setItem("last_activity_time", now);
  }
}

/**
 * Ambil token aktif saat ini
 */
export function getAuthToken() {
  const rememberMe = localStorage.getItem("remember_me") === "true";
  const sessionActive = sessionStorage.getItem("session_active") === "true";

  if (!rememberMe && !sessionActive) {
    clearAuthStorage();
    return "";
  }

  return sessionStorage.getItem("token") || localStorage.getItem("token") || "";
}

/**
 * Ambil objek user aktif saat ini
 */
export function getCurrentUser() {
  const rememberMe = localStorage.getItem("remember_me") === "true";
  const sessionActive = sessionStorage.getItem("session_active") === "true";

  if (!rememberMe && !sessionActive) {
    clearAuthStorage();
    return null;
  }

  try {
    const raw = sessionStorage.getItem("user") || localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

/**
 * Bersihkan seluruh kredensial auth lokal
 */
export function clearAuthStorage() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("remember_me");
  localStorage.removeItem("last_activity_time");
  localStorage.removeItem("selectedUnit");
  localStorage.removeItem("simulated_role");
  sessionStorage.clear();
}

/**
 * Ambil role aktif saat ini (memperhatikan simulasi superadmin)
 */
export function getActiveRole() {
  const user = getCurrentUser();
  if (!user) return "";
  const sim = localStorage.getItem("simulated_role");
  const isSuper = user.baseRole === "superadmin" || user.role_id === 1 || user.email?.startsWith("superadmin");
  if (sim && isSuper) {
    return sim.toLowerCase();
  }
  return String(user.role || "").toLowerCase();
}

/**
 * Atur role simulasi Superadmin
 */
export function setSimulatedRole(newRole) {
  const user = getCurrentUser();
  if (!user) return;

  if (newRole === "superadmin" || !newRole) {
    localStorage.removeItem("simulated_role");
    sessionStorage.removeItem("simulated_role");
    const updatedUser = {
      ...user,
      role: "superadmin",
      baseRole: "superadmin",
      simulatedRole: null,
    };
    localStorage.setItem("user", JSON.stringify(updatedUser));
    if (sessionStorage.getItem("session_active") === "true") {
      sessionStorage.setItem("user", JSON.stringify(updatedUser));
    }
  } else {
    localStorage.setItem("simulated_role", newRole);
    sessionStorage.setItem("simulated_role", newRole);
    const updatedUser = {
      ...user,
      baseRole: user.baseRole || user.role || "superadmin",
      role: newRole,
      simulatedRole: newRole,
    };
    localStorage.setItem("user", JSON.stringify(updatedUser));
    if (sessionStorage.getItem("session_active") === "true") {
      sessionStorage.setItem("user", JSON.stringify(updatedUser));
    }
  }
}

/**
 * Update timestamp aktivitas terakhir (throttled)
 */
let lastThrottleTime = 0;
export function recordUserActivity() {
  const rememberMe = localStorage.getItem("remember_me") === "true";
  if (rememberMe) return; // 'Ingat Saya' berlaku mutlak 24 jam, tidak terpengaruh idle timer 3 jam

  const now = Date.now();
  if (now - lastThrottleTime > 5000) { // maksimal update setiap 5 detik
    lastThrottleTime = now;
    sessionStorage.setItem("last_activity_time", now.toString());
    localStorage.setItem("last_activity_time", now.toString());
  }
}

/**
 * Cek apakah user sedang idle melebihi batas (3 jam)
 */
export function isUserIdle(timeoutMs = INACTIVITY_TIMEOUT_MS) {
  const rememberMe = localStorage.getItem("remember_me") === "true";
  if (rememberMe) return false;

  const token = getAuthToken();
  if (!token) return false;

  const last = Number(
    sessionStorage.getItem("last_activity_time") ||
    localStorage.getItem("last_activity_time") ||
    Date.now()
  );

  return Date.now() - last >= timeoutMs;
}

/**
 * Logout user secara menyeluruh
 */
export async function logoutUser(reason = null) {
  const token = getAuthToken();
  if (token) {
    try {
      await fetch(`${API_BASE}/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });
    } catch (e) {
      console.warn("Server logout notification failed:", e);
    }
  }

  clearAuthStorage();

  if (reason === "inactivity") {
    sessionStorage.setItem("logout_reason", "inactivity");
  }

  window.location.href = "/";
}
