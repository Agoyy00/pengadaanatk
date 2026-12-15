import { useEffect } from "react";
import {
  getAuthToken,
  recordUserActivity,
  isUserIdle,
  logoutUser,
  INACTIVITY_TIMEOUT_MS,
} from "../utils/auth";
import Swal from "sweetalert2";

export default function useInactivityTimer() {
  useEffect(() => {
    const token = getAuthToken();
    const rememberMe = localStorage.getItem("remember_me") === "true";

    // Jika belum login atau menggunakan fitur 'Ingat Saya' (24 jam mutlak), idle timer 3 jam tidak perlu aktif
    if (!token || rememberMe) {
      return;
    }

    // Pastikan timestamp aktivitas awal tercatat
    recordUserActivity();

    // Fungsi cek dan eksekusi logout jika tidak aktif
    const checkIdle = () => {
      if (isUserIdle(INACTIVITY_TIMEOUT_MS)) {
        logoutUser("inactivity");
      }
    };

    // Event listener interaksi fisik pengguna
    const handleActivity = () => {
      recordUserActivity();
    };

    const activityEvents = ["mousemove", "mousedown", "keydown", "scroll", "touchstart"];
    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, handleActivity, { passive: true });
    });

    // Pengecekan berkala setiap 30 detik
    const timerInterval = setInterval(checkIdle, 30000);

    // Pengecekan saat tab kembali aktif atau laptop baru bangun dari sleep
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        checkIdle();
      }
    };

    window.addEventListener("focus", checkIdle);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, handleActivity);
      });
      clearInterval(timerInterval);
      window.removeEventListener("focus", checkIdle);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);
}
