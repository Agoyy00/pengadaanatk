import React from "react";
import { BRANDING } from "../components/Branding";

import logoYarsi from "../components/LogoYarsi-removebg-preview.png";

export default function Navbar({ onLoginClick }) {
  return (
    <nav className="landing-navbar">
      {/* BRAND SECTION */}
      <div className="landing-navbar-brand">
        {/* Logo YARSI - White */}
        <img
          src={logoYarsi}
          alt="Logo YARSI"
          className="landing-navbar-logo"
        />

        <div style={{ display: "flex", flexDirection: "column" }}>
          {/* LOGO TITLE - Luxury Typography */}
          <div className="landing-navbar-title">
            YAS WEB
          </div>

          {/* SUBTITLE - Minimalist */}
          <div className="landing-navbar-sub">
            {BRANDING.fullName}
          </div>
        </div>
      </div>
    </nav>
  );
}