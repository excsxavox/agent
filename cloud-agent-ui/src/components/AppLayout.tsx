import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useMemo } from "react";

export default function AppLayout() {
  const mockBanner = useMemo(() => import.meta.env.VITE_USE_MOCK === "true", []);
  const { pathname } = useLocation();
  const studioWide = pathname === "/agents" || pathname === "/flows" || pathname === "/run";

  return (
    <div className="app">
      <header className="header">
        <div className="header__inner header__inner--with-nav">
          <div className="header__brand">
            <h1 className="logo">Agente Cursor</h1>
            <p className="tagline">Flujos de agentes · software, consultoría y operaciones · API propia</p>
          </div>
          <nav className="app-nav" aria-label="Secciones">
            <NavLink to="/design" className={({ isActive }) => `app-nav__link${isActive ? " app-nav__link--active" : ""}`}>
              Diseño
            </NavLink>
            <NavLink to="/agents" className={({ isActive }) => `app-nav__link${isActive ? " app-nav__link--active" : ""}`}>
              Agentes
            </NavLink>
            <NavLink to="/flows" className={({ isActive }) => `app-nav__link${isActive ? " app-nav__link--active" : ""}`}>
              Flujos guardados
            </NavLink>
          </nav>
        </div>
      </header>

      <div
        className={`container container--studio${studioWide ? " container--studio-wide" : ""}`}
      >
        {mockBanner && (
          <div className="banner" role="status">
            Modo mock activo (<code>VITE_USE_MOCK=true</code>): no se llama a ningún backend real.
          </div>
        )}
        <Outlet />
      </div>
    </div>
  );
}
