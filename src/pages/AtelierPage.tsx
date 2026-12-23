import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Plus, Wrench } from "lucide-react";
import { useStore } from "../lib/store";
import { creerIntervention, STATUTS, totalTravaux } from "../lib/atelier";
import { dateFr, dinars } from "../lib/format";
import { matches, NOMBRE_INVALIDE, parseNumber, saisieInvalide, today } from "../lib/utils";
import type { Intervention, StatutIntervention } from "../lib/types";
import { PageHeader } from "../components/Layout";
import { Badge } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { Field, Input, Select, Switch, Textarea } from "../components/ui/input";
import { SearchInput } from "../components/common";
import { ClientDialog, VehiculeDialog } from "../components/forms";
import { MarqueLogo } from "../components/MarqueLogo";
import { useToast } from "../components/ui/toast";
import { cn } from "../lib/utils";

const COULEURS: Record<StatutIntervention, string> = {
  recu: "border-t-slate-400",
  en_cours: "border-t-blue-600",
  pret: "border-t-emerald-600",
  livre: "border-t-slate-300",
};

export function AtelierPage() {
  const { db } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [ouvrir, setOuvrir] = useState(false);
  const [toutLivre, setToutLivre] = useState(false);

  const colonnes = useMemo(() => {
    const limite = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const liste = db.interventions.filter((i) => matches(q, i.numero, i.client.nom, i.client.telephone, i.vehicule?.immatriculation, i.demande));
    return STATUTS.map((s) => ({
      ...s,
      items: liste
        .filter((i) => i.statut === s.id)
        .filter((i) => s.id !== "livre" || toutLivre || (i.dateSortie ?? i.dateEntree) >= limite)
        .sort((a, b) => b.dateEntree.localeCompare(a.dateEntree) || b.numero.localeCompare(a.numero)),
    }));
  }, [db.interventions, q, toutLivre]);

  return (
    <>
      <PageHeader
        title="Atelier"
        description={`${db.interventions.filter((i) => i.statut !== "livre").length} véhicule(s) à l'atelier`}
        actions={
          <Button onClick={() => setOuvrir(true)} disabled={db.clients.length === 0}>
            <Plus /> Nouvelle intervention
          </Button>
        }
      />
      <div className="mb-4 flex items-center gap-4">
        <SearchInput value={q} onChange={setQ} placeholder="Immatriculation, client, n°…" />
        <Switch checked={toutLivre} onChange={setToutLivre} label="Afficher tous les véhicules livrés" />
      </div>
      <div className="grid grid-cols-4 gap-4">
        {colonnes.map((c) => (
          <div key={c.id} className="flex min-h-[60vh] flex-col rounded-xl bg-slate-100/70 p-3">
            <div className="mb-3 flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold text-slate-700">{c.label}</h2>
              <Badge>{c.items.length}</Badge>
            </div>
            <div className="flex flex-col gap-2">
              {c.items.length === 0 && <p className="px-1 py-6 text-center text-xs text-slate-400">Aucun véhicule</p>}
              {c.items.map((i) => (
                <CarteIntervention key={i.id} i={i} onClick={() => navigate(`/atelier/${i.id}`)} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <NouvelleInterventionDialog open={ouvrir} onClose={() => setOuvrir(false)} onCreated={(id) => navigate(`/atelier/${id}`)} />
    </>
  );
}

function CarteIntervention({ i, onClick }: { i: Intervention; onClick: () => void }) {
  const total = totalTravaux(i);
  return (
    <button onClick={onClick} className={cn("cursor-pointer rounded-lg border border-t-4 border-slate-200 bg-white p-3 text-left shadow-sm hover:shadow", COULEURS[i.statut])}>
      <div className="flex items-center gap-2">
        {i.vehicule && <MarqueLogo marque={i.vehicule.marque} size="sm" />}
        <span className="font-mono text-sm font-semibold text-slate-900">{i.vehicule?.immatriculation ?? "Sans véhicule"}</span>
        <span className="ml-auto text-xs text-slate-400">{i.numero}</span>
      </div>
      {i.vehicule && (
        <p className="mt-0.5 text-xs text-slate-500">
          {i.vehicule.marque} {i.vehicule.modele}
        </p>
      )}
      <p className="mt-2 text-sm font-medium text-slate-800">{i.client.nom}</p>
      {i.demande && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{i.demande}</p>}
      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
        <span className="flex items-center gap-1">
          <CalendarDays className="size-3.5" /> {dateFr(i.dateEntree)}
        </span>
        {total > 0 && <span className="font-medium text-slate-700">{dinars(total)}</span>}
        {i.factureId && <Badge tone="green">Facturée</Badge>}
      </div>
    </button>
  );
}

export function NouvelleInterventionDialog({
  open,
  onClose,
  onCreated,
  clientIdInitial,
  vehiculeIdInitial,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
  clientIdInitial?: string;
  vehiculeIdInitial?: string;
}) {
  const { db, update } = useStore();
  const toast = useToast();
  const [clientId, setClientId] = useState(clientIdInitial ?? "");
  const [vehiculeId, setVehiculeId] = useState(vehiculeIdInitial ?? "");
  const [km, setKm] = useState("");
  const [demande, setDemande] = useState("");
  const [date, setDate] = useState(today());
  const [err, setErr] = useState("");
  const [newClient, setNewClient] = useState(false);
  const [newCar, setNewCar] = useState(false);
  const clients = [...db.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const vehicules = db.vehicules.filter((v) => v.clientId === clientId);

  function creer() {
    setErr("");
    if (!clientId) return setErr("Choisissez un client.");
    if (saisieInvalide(km)) return setErr(`Kilométrage. ${NOMBRE_INVALIDE}`);
    const i = update((d) =>
      creerIntervention(d, {
        clientId,
        vehiculeId: vehiculeId || null,
        kilometrage: km.trim() ? Math.round(parseNumber(km)) : null,
        demande,
        dateEntree: date,
      }),
    );
    toast.success(`Intervention ${i.numero} ouverte.`);
    onClose();
    setClientId("");
    setVehiculeId("");
    setKm("");
    setDemande("");
    onCreated(i.id);
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        wide
        title="Nouvelle intervention"
        description="Le véhicule entre à l'atelier. Les travaux s'ajoutent ensuite, puis le devis ou la facture."
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button onClick={creer}>
              <Wrench /> Ouvrir l'intervention
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4">
          <Field label="Client" required className="col-span-2">
            <div className="flex gap-2">
              <Select
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setVehiculeId("");
                }}
              >
                <option value="">— Choisir un client —</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom} {c.telephone && `(${c.telephone})`}
                  </option>
                ))}
              </Select>
              <Button variant="outline" onClick={() => setNewClient(true)}>
                <Plus /> Nouveau
              </Button>
            </div>
          </Field>
          <Field label="Véhicule">
            <div className="flex gap-2">
              <Select
                value={vehiculeId}
                disabled={!clientId}
                onChange={(e) => {
                  setVehiculeId(e.target.value);
                  setKm(db.vehicules.find((v) => v.id === e.target.value)?.kilometrage?.toString() ?? "");
                }}
              >
                <option value="">— Choisir —</option>
                {vehicules.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.immatriculation} — {v.marque} {v.modele}
                  </option>
                ))}
              </Select>
              <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" disabled={!clientId} onClick={() => setNewCar(true)} title="Ajouter un véhicule">
                <Plus />
              </Button>
            </div>
          </Field>
          <Field label="Kilométrage">
            <Input inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} disabled={!vehiculeId} />
          </Field>
          <Field label="Date d'entrée">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value || today())} />
          </Field>
          <Field label="Demande du client" className="col-span-2">
            <Textarea value={demande} onChange={(e) => setDemande(e.target.value)} placeholder="Bruit au freinage, vidange, pose de jantes…" />
          </Field>
          {err && <p className="col-span-2 text-sm text-red-600">{err}</p>}
        </div>
      </Dialog>
      <ClientDialog open={newClient} onClose={() => setNewClient(false)} onSaved={(c) => setClientId(c.id)} />
      <VehiculeDialog
        open={newCar}
        onClose={() => setNewCar(false)}
        clientId={clientId}
        onSaved={(v) => {
          setVehiculeId(v.id);
          setKm(v.kilometrage?.toString() ?? "");
        }}
      />
    </>
  );
}
