import axios from "axios";
import { getAuthToken, clearAuthStorage, recordUserActivity } from "./utils/auth";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || "http://localhost:8000/api",
  headers: {
    Accept: "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  recordUserActivity();
  return config;
});

api.interceptors.response.use(
  (response) => {
    recordUserActivity();
    return response;
  },
  (error) => {
    if (error.response && error.response.status === 401) {
      clearAuthStorage();
      if (window.location.pathname !== "/") {
        window.location.href = "/";
      }
    }
    return Promise.reject(error);
  }
);

export default api;