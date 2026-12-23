// Démarrage : lit les infos, affiche la connexion si besoin, puis charge les données.

import { useCallback, useEffect, useState } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { backend, errorMessage } from "./lib/backend";
import { dbVide, normaliserDb } from "./lib/db";
import { StoreProvider } from "./lib/store";
import type { AppInfo, Db } from "./lib/types";
import { Layout } from "./components/Layout";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ClientsPage } from "./pages/ClientsPage";
import { ClientDetailPage } from "./pages/ClientDetailPage";
import { VehiculesPage } from "./pages/VehiculesPage";
import { VehiculeDetailPage } from "./pages/VehiculeDetailPage";
import { StockPage } from "./pages/StockPage";
import { FacturesPage } from "./pages/FacturesPage";
import { DocumentFormPage } from "./pages/DocumentFormPage";
import { FactureDetailPage } from "./pages/FactureDetailPage";
import { ParametresPage } from "./pages/ParametresPage";
import { ListesPage } from "./pages/ListesPage";
import { AtelierPage } from "./pages/AtelierPage";
import { InterventionPage } from "./pages/InterventionPage";
import { DevisPage } from "./pages/DevisPage";
import { DevisDetailPage } from "./pages/DevisDetailPage";
import { AchatsPage } from "./pages/AchatsPage";
import { RapportsPage } from "./pages/RapportsPage";

type Phase =
  | { kind: "loading" }
  | { kind: "login"; info: AppInfo }
  | { kind: "ready"; info: AppInfo; db: Db }
  | { kind: "error"; message: string };

export default function App() {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });

  const open = useCallback(async (info: AppInfo, username: string, password: string) => {
    const json = await backend.unlock(username, password);
    const raw = JSON.parse(json);
    const db = raw === null ? dbVide() : normaliserDb(raw);
    // Premier démarrage, ou données d'une version sans listes : on enregistre la version mise à niveau.
    if (raw === null || !raw.listes || !raw.interventions) await backend.save(JSON.stringify(db));
    setPhase({ kind: "ready", info: { ...info, unlocked: true }, db });
  }, []);

  const start = useCallback(async () => {
    try {
      const info = await backend.appInfo();
      document.title = `${info.shopName} — Gestion`;
      if (info.authEnabled) setPhase({ kind: "login", info });
      else await open(info, "", "");
    } catch (e) {
      setPhase({ kind: "error", message: errorMessage(e) });
    }
  }, [open]);

  useEffect(() => {
    void start();
  }, [start]);

  if (phase.kind === "loading") {
    return (
      <div className="flex h-full items-center justify-center text-slate-500">
        <Loader2 className="mr-2 size-5 animate-spin" /> Chargement…
      </div>
    );
  }
  if (phase.kind === "error") {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="max-w-lg rounded-xl border border-red-200 bg-white p-6 text-sm text-red-800 shadow">
          <p className="mb-2 font-semibold">Impossible d'ouvrir les données</p>
          <p>{phase.message}</p>
          <p className="mt-4 text-slate-600">
            Si le fichier est endommagé, restaurez une sauvegarde (voir le README, section « Sauvegardes »).
          </p>
        </div>
      </div>
    );
  }
  if (phase.kind === "login") {
    return <LoginPage info={phase.info} onLogin={(u, p) => open(phase.info, u, p)} />;
  }
  return (
    <StoreProvider initial={phase.db} info={phase.info} onLock={() => setPhase({ kind: "login", info: { ...phase.info, authEnabled: true } })}>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<DashboardPage />} />
            <Route path="atelier" element={<AtelierPage />} />
            <Route path="atelier/:id" element={<InterventionPage />} />
            <Route path="devis" element={<DevisPage />} />
            <Route path="devis/:id" element={<DevisDetailPage />} />
            <Route path="achats" element={<AchatsPage />} />
            <Route path="rapports" element={<RapportsPage />} />
            <Route path="clients" element={<ClientsPage />} />
            <Route path="clients/:id" element={<ClientDetailPage />} />
            <Route path="vehicules" element={<VehiculesPage />} />
            <Route path="vehicules/:id" element={<VehiculeDetailPage />} />
            <Route path="stock" element={<StockPage />} />
            <Route path="factures" element={<FacturesPage />} />
            <Route path="factures/nouvelle" element={<DocumentFormPage key="facture" mode="facture" />} />
            <Route path="devis/nouveau" element={<DocumentFormPage key="devis" mode="devis" />} />
            <Route path="devis/:id/modifier" element={<DocumentFormPage key="devis-edit" mode="devis" />} />
            <Route path="factures/:id" element={<FactureDetailPage />} />
            <Route path="listes" element={<ListesPage />} />
            <Route path="parametres" element={<ParametresPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </StoreProvider>
  );
}
