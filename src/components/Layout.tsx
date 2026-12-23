import { NavLink, Outlet } from "react-router-dom";
import { BarChart3, Car, FileSignature, FileText, Hammer, LayoutDashboard, ListTree, Lock, Package, Settings, ShoppingCart, Users, Wrench } from "lucide-react";
import { RechercheGlobale } from "./RechercheGlobale";
import { useStore } from "../lib/store";
import { stockBas } from "../lib/billing";
import { cn } from "../lib/utils";

const NAV = [
  { to: "/", label: "Tableau de bord", icon: LayoutDashboard, end: true },
  { to: "/atelier", label: "Atelier", icon: Hammer },
  { to: "/devis", label: "Devis", icon: FileSignature },
  { to: "/factures", label: "Factures", icon: FileText },
  { to: "/clients", label: "Clients", icon: Users },
  { to: "/vehicules", label: "Véhicules", icon: Car },
  { to: "/stock", label: "Stock", icon: Package },
  { to: "/achats", label: "Achats", icon: ShoppingCart },
  { to: "/rapports", label: "Rapports", icon: BarChart3 },
  { to: "/listes", label: "Listes", icon: ListTree },
  { to: "/parametres", label: "Paramètres", icon: Settings },
];

export function Layout() {
  const { db, info, lock } = useStore();
  const alertes = db.pieces.filter(stockBas).length;
  const auGarage = db.interventions.filter((i) => i.statut !== "livre").length;
  const authOn = info.authEnabled;

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col bg-slate-900 text-slate-300">
        <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-amber-500 text-slate-900">
            <Wrench className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-white" title={info.shopName}>
              {info.shopName}
            </p>
            <p className="text-xs text-slate-400">Gestion d'atelier</p>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 p-3">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  isActive ? "bg-slate-800 text-white" : "hover:bg-slate-800/60 hover:text-white",
                )
              }
            >
              <Icon className="size-4" />
              <span className="flex-1">{label}</span>
              {to === "/atelier" && auGarage > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-slate-900" title="Véhicules au garage">{auGarage}</span>
              )}
              {to === "/stock" && alertes > 0 && (
                <span className="rounded-full bg-red-500 px-1.5 text-xs font-semibold text-white">{alertes}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-800 p-3 text-xs text-slate-500">
          {authOn && (
            <button
              onClick={() => void lock()}
              className="mb-2 flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <Lock className="size-4" /> Verrouiller
            </button>
          )}
          <p className="px-3">Version {info.version}</p>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-30 border-b border-slate-200 bg-slate-50/90 px-8 py-3 backdrop-blur">
          <RechercheGlobale />
        </div>
        <div className="w-full p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  icon,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-3">
        {icon}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
