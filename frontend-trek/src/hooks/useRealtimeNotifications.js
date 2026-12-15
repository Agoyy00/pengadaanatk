import { useState, useEffect, useCallback, useRef } from "react";
import api from "../api";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000/api";

export default function useRealtimeNotifications(role) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const eventSourceRef = useRef(null);

  const fetchInitial = useCallback(async () => {
    const storedUser = localStorage.getItem("user");
    const user = storedUser ? JSON.parse(storedUser) : null;
    if (!user?.id) return;

    try {
      const res = await api.get(`/notifications?user_id=${user.id}&role=${encodeURIComponent(role || "")}`);
      if (res.data?.success && Array.isArray(res.data.notifications)) {
        const notifs = res.data.notifications;
        setNotifications(notifs);
        setUnreadCount(notifs.filter((n) => !n.is_read).length);
      }
    } catch (err) {
      // silent fail on initial fetch
    }
  }, [role]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      setIsConnected(false);
      return;
    }

    // Initial fetch to have instant data
    fetchInitial();

    // Setup Server-Sent Events (SSE) stream for real-time notifications
    const sseUrl = `${API_BASE}/notifications/stream?token=${encodeURIComponent(token)}&role=${encodeURIComponent(role || "")}`;
    let es;

    try {
      es = new EventSource(sseUrl);
      eventSourceRef.current = es;

      es.onopen = () => {
        setIsConnected(true);
      };

      const handleData = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.success) {
            if (Array.isArray(payload.notifications)) {
              setNotifications(payload.notifications);
            }
            if (typeof payload.unread_count === "number") {
              setUnreadCount(payload.unread_count);
            }
            window.dispatchEvent(
              new CustomEvent("notifications-updated", { detail: payload })
            );
          }
        } catch (e) {
          console.error("Error parsing SSE notification payload:", e);
        }
      };

      es.addEventListener("notifications", handleData);
      es.onmessage = handleData;

      es.onerror = () => {
        setIsConnected(false);
        // EventSource will automatically attempt to reconnect
      };
    } catch (err) {
      console.warn("EventSource connection failed, falling back to manual fetch:", err);
    }

    return () => {
      if (es) {
        es.close();
      }
      setIsConnected(false);
    };
  }, [role, fetchInitial]);

  const markAsRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error("Gagal menandai notifikasi dibaca:", err);
    }
  };

  const markAllAsRead = async () => {
    const storedUser = localStorage.getItem("user");
    const user = storedUser ? JSON.parse(storedUser) : null;
    if (!user?.id) return;

    try {
      await api.patch(`/notifications/mark-all-read?user_id=${user.id}`);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error("Gagal menandai semua notifikasi dibaca:", err);
    }
  };

  return {
    notifications,
    unreadCount,
    isConnected,
    markAsRead,
    markAllAsRead,
    refresh: fetchInitial,
  };
}
