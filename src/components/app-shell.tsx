import { useEffect, useRef, useState, type ComponentType } from "react";
import { Link, useRouterState, useNavigate, useRouteContext } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  CalendarDays,
  ShoppingBag,
  Boxes,
  Dog,
  Users,
  UserCog,
  Tags,
  BarChart3,
  Percent,
  Settings,
  Menu,
  X,
  LogOut,
  Bell,
  Shield,
  Stethoscope,
  ChevronDown,
  Home,
  BedDouble,
  ListChecks,
  CircleHelp,
  Route as RouteIcon,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { consumeAccessDenied } from "@/lib/access-denied";
import { BrandMark, PawIcon } from "@/components/brand";
import { logout as apiLogout, resolveMediaUrl } from "@/lib/api";
import {
  OWNER_HOME_PATH,
  RUTAS_PATH,
  canAccessAyuda,
  canAccessPath,
  canAccessRutas,
  hotelSections,
  isPanelNavVisible,
  normalizeRole,
  panelNavLabel,
  prioritizeModuleBlocks,
  sortPanelNavPaths,
  veterinarySections,
} from "@/lib/roles";
import { markNotificationsRead, notificationsQuery, getBusinessSettings } from "@/lib/spa-queries";
import { initials, shortDate, time } from "@/lib/format";
import { EmacCredit } from "@/components/emac-credit";
import { OwnerAccountMenu } from "@/components/owner-account-menu";
import { OwnerTabBar } from "@/components/owner-tab-bar";
import { PwaInstallItem } from "@/components/pwa-install-item";
import { applyPanelNavOrder } from "@/lib/panel-nav-order";
import { isOwnerApp } from "@/lib/owner-app";
import { OWNER_TIMELINE_PATH, showOwnerTimelineNav } from "@/lib/owner-timeline";
import { AYUDA_PATH } from "@/lib/help-flujos";

const NAV = [
  { id: "dashboard", to: "/panel", label: "Dashboard", icon: LayoutDashboard },
  { id: "agenda", to: "/panel/agenda", label: "Agenda", icon: CalendarDays },
  { id: "ventas", to: "/panel/ventas", label: "Ventas", icon: ShoppingBag },
  { id: "inventario", to: "/panel/inventario", label: "Inventario", icon: Boxes },
  { id: "mascotas", to: "/panel/mascotas", label: "Mascotas", icon: Dog },
  { id: "propietarios", to: "/panel/propietarios", label: "Usuarios", icon: Users },
  { id: "personal", to: "/panel/personal", label: "Staff", icon: UserCog },
  { id: "precios", to: "/panel/precios", label: "Servicios", icon: Tags },
  { id: "reportes", to: "/panel/reportes", label: "Reportes", icon: BarChart3 },
  { id: "promociones", to: "/panel/promociones", label: "Promociones", icon: Percent },
  { id: "configuracion", to: "/panel/configuracion", label: "Configuración", icon: Settings },
  { id: "permisos", to: "/panel/permisos", label: "Roles y permisos", icon: Shield },
] as const;

type NavLinkItem = {
  id: string;
  to: (typeof NAV)[number]["to"];
  label: string;
  icon: (typeof NAV)[number]["icon"];
};
type NavBlock = { id: string; kind: "link"; item: NavLinkItem } | { id: string; kind: "module" };

function ModuleExpandableNav({
  title,
  icon: Icon,
  sections,
  pathname,
  onNavigate,
  activePrefix,
}: {
  title: string;
  icon: ComponentType<{ className?: string }>;
  sections: { path: string; label: string; group?: string }[];
  pathname: string;
  onNavigate: () => void;
  activePrefix: string;
}) {
  const here =
    pathname === activePrefix ||
    pathname.startsWith(`${activePrefix}/`) ||
    sections.some((section) => pathname === section.path);
  const [expanded, setExpanded] = useState(here);
  useEffect(() => {
    if (here) setExpanded(true);
  }, [here]);
  if (!sections.length) return null;
  const menuId = `nav-module-${activePrefix.replace(/\W+/g, "-")}`;
  const top = sections.filter((s) => !s.group);
  const config = sections.filter((s) => s.group === "config");
  const linkClass = (active: boolean, nested = false) =>
    cn(
      "flex items-center rounded-xl py-2 pr-3.5 text-sm font-medium transition-all duration-200",
      nested ? "pl-14" : "pl-11",
      active
        ? "bg-primary text-primary-foreground shadow-soft"
        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
    );
  return (
    <div className="pt-1">
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent"
        aria-expanded={expanded}
        aria-controls={menuId}
        onClick={() => setExpanded((value) => !value)}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
        <span className="truncate">{title}</span>
        <ChevronDown
          aria-hidden
          className={cn("ml-auto h-4 w-4 shrink-0 transition-transform", expanded && "rotate-180")}
        />
      </button>
      {expanded ? (
        <div id={menuId} role="group" aria-label={title}>
          {top.map((section) => {
            const active = pathname === section.path;
            return (
              <Link
                key={section.path}
                to={section.path}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={linkClass(active)}
              >
                <span className="truncate">{section.label}</span>
              </Link>
            );
          })}
          {config.length ? (
            <div role="group" aria-label="Configuración" className="pt-1">
              <p className="px-3 pl-11 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Configuración
              </p>
              {config.map((section) => {
                const active = pathname === section.path || pathname.startsWith(`${section.path}/`);
                return (
                  <Link
                    key={section.path}
                    to={section.path}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={linkClass(active, true)}
                  >
                    <span className="truncate">{section.label}</span>
                  </Link>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function AppShell({
  title,
  subtitle,
  actions,
  immersive = false,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  /** En celular el contenido empieza arriba de todo y el encabezado flota sobre él. */
  immersive?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user } = useRouteContext({ from: "/_authenticated" });
  const role = normalizeRole(user?.role);
  const profileLocked = role === "cliente" && user?.profile_complete === false;
  const needsPet = role === "cliente" && user?.profile_complete !== false && !!user?.needs_pet;
  const allowedNav = profileLocked
    ? []
    : needsPet
      ? NAV.filter((item) => item.to === "/panel/mascotas")
      : NAV.filter((item) => isPanelNavVisible(user, item.to));
  const nav = sortPanelNavPaths(
    allowedNav.map((item) => item.to),
    role,
  ).flatMap((path) => {
    const item = NAV.find((n) => n.to === path);
    if (!item) return [];
    return [{ ...item, label: panelNavLabel(item.to, role) }];
  });
  // Dueño con hotel y/o vet ON: timeline "Mis servicios" (C). Con solo spa sería duplicado de Mi agenda.
  const showOwnerTimeline = !profileLocked && !needsPet && showOwnerTimelineNav(user);
  const ownerApp = isOwnerApp(user);
  const showOwnerHome = ownerApp && canAccessPath(role, OWNER_HOME_PATH, user?.modules);
  const vetSections = veterinarySections(user);
  const hotelNavSections = hotelSections(user);
  const showRutas = !profileLocked && !needsPet && canAccessRutas(user);
  const showAyuda = !profileLocked && !needsPet && canAccessAyuda(role);
  const qc = useQueryClient();
  const notifs = useQuery(notificationsQuery);
  const business = useQuery({
    queryKey: ["business-settings"],
    queryFn: getBusinessSettings,
  });
  // Orden guardado en Config → Inicio: se aplica DESPUÉS del filtro de permisos.
  // Veterinaria y Hotel se mueven como un bloque (subítems fijos). Cliente conserva su orden propio.
  const navBlocks: NavBlock[] = [
    ...nav.map((item) => ({ id: item.id, kind: "link" as const, item })),
    ...(vetSections.length ? [{ id: "veterinaria", kind: "module" as const }] : []),
    ...(hotelNavSections.length ? [{ id: "hotel", kind: "module" as const }] : []),
    ...(showRutas ? [{ id: "rutas", kind: "module" as const }] : []),
  ];
  // Staff Corte 2 (mock A): persona de oficio ve su módulo primero y solo su núcleo spa.
  const orderedNavBlocks =
    role === "cliente"
      ? navBlocks
      : prioritizeModuleBlocks(user, applyPanelNavOrder(navBlocks, business.data?.panel_nav_order));
  const unread = notifs.data?.unread_count ?? 0;

  const readMut = useMutation({
    mutationFn: () => markNotificationsRead(),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  // Una guía de ruta rebotó a esta persona: aviso único (mismo texto en todas las guías).
  useEffect(() => {
    const denied = consumeAccessDenied();
    if (denied) toast.message(denied, { duration: 8000 });
  }, [pathname]);

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!notifRef.current?.contains(event.target as Node)) setNotifOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNotifOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [notifOpen]);

  const signOut = async () => {
    apiLogout();
    navigate({ to: "/home" });
  };

  return (
    <div className="spa-canvas min-h-[calc(100svh-var(--env-banner-height,0px))] overflow-x-clip bg-background">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-[calc(var(--env-banner-height,0px)+0.75rem)] focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Saltar al contenido
      </a>
      {open ? (
        <button
          aria-label="Cerrar menú"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-primary/25 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      <aside
        className={cn(
          "fixed bottom-0 left-0 top-[var(--env-banner-height,0px)] z-40 flex w-[268px] flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-300",
          open ? "translate-x-0" : "-translate-x-full",
          "lg:translate-x-0",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 lg:py-4">
          <Link
            to="/home"
            onClick={() => setOpen(false)}
            className="min-w-0 rounded-xl outline-none ring-offset-background transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Ir al inicio"
          >
            <BrandMark
              compact
              tagline
              tradeName={business.data?.trade_name ?? null}
              slogan={business.data?.slogan ?? null}
              shortName={business.data?.short_name ?? null}
              brandName={business.data?.brand_name ?? null}
              descriptor={business.data?.descriptor ?? null}
              logoUrl={business.data?.logo_url ?? null}
              identityStyles={business.data?.identity_styles ?? null}
            />
          </Link>
          <button
            onClick={() => setOpen(false)}
            className="rounded-lg p-2 text-muted-foreground hover:bg-sidebar-accent lg:hidden"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="gold-rule mx-5" />

        <nav
          aria-label="Menú del panel"
          className="scroll-hint-y mt-3 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-8 lg:mt-4 lg:space-y-1 lg:pb-6"
        >
          {showOwnerHome ? (
            <Link
              to={OWNER_HOME_PATH}
              onClick={() => setOpen(false)}
              aria-current={pathname === OWNER_HOME_PATH ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200",
                pathname === OWNER_HOME_PATH
                  ? "bg-primary text-primary-foreground shadow-soft"
                  : "text-sidebar-foreground hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <Home className="h-[18px] w-[18px] shrink-0" aria-hidden />
              <span className="truncate">Inicio</span>
            </Link>
          ) : null}
          {showOwnerTimeline ? (
            <Link
              to={OWNER_TIMELINE_PATH}
              onClick={() => setOpen(false)}
              aria-current={pathname === OWNER_TIMELINE_PATH ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200",
                pathname === OWNER_TIMELINE_PATH
                  ? "bg-primary text-primary-foreground shadow-soft"
                  : "text-sidebar-foreground hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <ListChecks className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">Mis servicios</span>
            </Link>
          ) : null}
          {orderedNavBlocks.map((block) => {
            if (block.kind === "module") {
              if (block.id === "rutas") {
                const active = pathname === RUTAS_PATH || pathname.startsWith(`${RUTAS_PATH}/`);
                return (
                  <div key="rutas">
                    <Link
                      to={RUTAS_PATH}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200",
                        active
                          ? "bg-primary text-primary-foreground shadow-soft"
                          : "text-sidebar-foreground hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      )}
                    >
                      <RouteIcon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                      <span className="truncate">Rutas</span>
                    </Link>
                  </div>
                );
              }
              return block.id === "veterinaria" ? (
                <ModuleExpandableNav
                  key="veterinaria"
                  title="Veterinaria"
                  icon={Stethoscope}
                  sections={vetSections}
                  pathname={pathname}
                  onNavigate={() => setOpen(false)}
                  activePrefix="/panel/veterinaria"
                />
              ) : (
                <ModuleExpandableNav
                  key="hotel"
                  title="Hotel"
                  icon={BedDouble}
                  sections={hotelNavSections}
                  pathname={pathname}
                  onNavigate={() => setOpen(false)}
                  activePrefix="/panel/hotel"
                />
              );
            }
            const { item } = block;
            const active =
              item.to === "/panel" ? pathname === "/panel" : pathname.startsWith(item.to);
            return (
              <div key={item.to}>
                <Link
                  to={item.to}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200",
                    active
                      ? "bg-primary text-primary-foreground shadow-soft"
                      : "text-sidebar-foreground hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  )}
                >
                  <item.icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              </div>
            );
          })}
        </nav>

        {showAyuda ? (
          <div className="shrink-0 px-3 pb-1">
            <Link
              to={AYUDA_PATH}
              onClick={() => setOpen(false)}
              aria-current={
                pathname === AYUDA_PATH || pathname.startsWith(`${AYUDA_PATH}/`)
                  ? "page"
                  : undefined
              }
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200",
                pathname === AYUDA_PATH || pathname.startsWith(`${AYUDA_PATH}/`)
                  ? "bg-primary text-primary-foreground shadow-soft"
                  : "text-sidebar-foreground hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <CircleHelp className="h-[18px] w-[18px] shrink-0" aria-hidden />
              <span className="truncate">Ayuda</span>
            </Link>
          </div>
        ) : null}
        <PwaInstallItem />

        <div className="paw-pattern m-3 hidden overflow-hidden rounded-2xl bg-blush/60 p-4 lg:[@media(min-height:56rem)]:block">
          <div className="relative">
            <PawIcon className="h-5 w-5 text-accent" />
            <p className="mt-2 text-sm font-semibold text-blush-foreground">Consentimos con amor</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Canina y felina
              {role === "colaborador" ? " · Staff" : ""}
            </p>
          </div>
        </div>

        <div className="mx-3 mb-2 mt-1 flex items-center gap-3 rounded-xl bg-sidebar-accent/40 px-3 py-2 lg:mt-0 lg:px-3.5 lg:py-2.5">
          {resolveMediaUrl(user?.photo_url) ? (
            <img
              src={resolveMediaUrl(user?.photo_url)}
              alt=""
              className="h-10 w-10 shrink-0 rounded-xl object-cover"
            />
          ) : (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-xs font-semibold text-accent-foreground">
              {initials(user?.full_name || user?.email || "?")}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-sidebar-foreground">
              {user?.full_name || user?.email}
            </p>
            {user?.full_name ? (
              <p className="hidden truncate text-xs text-muted-foreground lg:block">
                {user?.email}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={signOut}
            aria-label="Cerrar sesión"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive lg:hidden"
          >
            <LogOut className="h-[18px] w-[18px]" aria-hidden />
          </button>
        </div>
        <button
          onClick={signOut}
          className="mx-3 mb-4 hidden items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive lg:flex"
        >
          <LogOut className="h-[18px] w-[18px]" />
          Cerrar sesión
        </button>
        <EmacCredit className="mx-3 mb-4 hidden px-1 lg:block" />
      </aside>

      <div className="relative min-w-0 lg:pl-[268px]">
        <header
          className={cn(
            "z-20 border-border/70 lg:sticky lg:top-[var(--env-banner-height,0px)] lg:border-b lg:bg-background/80 lg:backdrop-blur-xl",
            immersive
              ? // Flota sobre el contenido: solo sus botones reciben el toque.
                "pointer-events-none absolute inset-x-0 top-0 lg:pointer-events-auto lg:inset-x-auto"
              : "sticky top-[var(--env-banner-height,0px)] border-b bg-background/80 backdrop-blur-xl",
          )}
        >
          <div className="flex items-center gap-3 px-4 py-3.5 sm:px-6">
            {ownerApp ? null : (
              <button
                onClick={() => setOpen(true)}
                className="rounded-xl border border-border bg-card p-2.5 text-primary shadow-soft lg:hidden"
                aria-label="Abrir menú"
              >
                <Menu className="h-4 w-4" />
              </button>
            )}
            <div className={cn("min-w-0 flex-1", immersive && "max-lg:sr-only")}>
              <h1 className="truncate font-display text-xl font-bold text-primary sm:text-2xl">
                {title}
              </h1>
              {subtitle ? (
                <p
                  className={cn(
                    "text-xs text-muted-foreground sm:text-sm",
                    ownerApp ? "line-clamp-2 lg:line-clamp-1" : "truncate",
                  )}
                >
                  {subtitle}
                </p>
              ) : null}
            </div>
            <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-2">
              {actions}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  className="relative grid h-11 w-11 place-items-center rounded-xl border border-border bg-card text-muted-foreground shadow-soft"
                  aria-label="Notificaciones"
                  aria-expanded={notifOpen}
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    if (!notifOpen && unread > 0) readMut.mutate();
                  }}
                >
                  <Bell className="h-4 w-4" />
                  {unread > 0 ? (
                    <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </button>
                {notifOpen ? (
                  <div className="absolute right-0 top-full z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-card p-3 shadow-lift">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Notificaciones
                    </p>
                    <ul className="max-h-72 space-y-2 overflow-y-auto">
                      {(notifs.data?.items ?? []).slice(0, 12).map((n) => (
                        <li key={n.id} className="rounded-xl bg-secondary/50 p-2.5 text-xs">
                          <button
                            type="button"
                            className="w-full min-w-0 text-left"
                            onClick={() => {
                              setNotifOpen(false);
                              if (
                                n.kind === "reschedule_request" ||
                                n.kind === "reschedule_result"
                              ) {
                                navigate({ to: "/panel/agenda" });
                              } else if (n.kind === "hotel_request") {
                                navigate({ to: "/panel/hotel" });
                              } else if (n.kind === "hotel_plan_request") {
                                navigate({ to: "/panel/ventas" });
                              } else if (n.kind === "hotel_request_result") {
                                navigate({ to: "/panel/precios" });
                              }
                            }}
                          >
                            <p className="break-words font-medium text-foreground">{n.title}</p>
                            <p className="mt-0.5 break-words text-muted-foreground">{n.body}</p>
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              {n.created_at
                                ? `${shortDate(n.created_at)} ${time(n.created_at)}`
                                : ""}
                            </p>
                          </button>
                        </li>
                      ))}
                      {!notifs.data?.items?.length ? (
                        <li className="p-2 text-xs text-muted-foreground">Sin avisos.</li>
                      ) : null}
                    </ul>
                  </div>
                ) : null}
              </div>
              {ownerApp ? <OwnerAccountMenu /> : null}
            </div>
          </div>
        </header>

        <main
          id="contenido-principal"
          tabIndex={-1}
          className={cn(
            "min-w-0 px-4 py-6 sm:px-6 sm:py-8",
            immersive && "max-lg:pt-0",
            ownerApp && "max-lg:pb-32",
          )}
        >
          <div className="mx-auto min-w-0 max-w-[1400px] animate-in fade-in duration-500">
            {children}
          </div>
        </main>
      </div>
      <OwnerTabBar user={user} />
    </div>
  );
}
