import { useState } from "react";
import { supprimerVehicule } from "../lib/suppression";
import { MarqueLogo } from "../components/MarqueLogo";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Car, FilePlus2, Wrench, History, Pencil, Trash2 } from "lucide-react";
import { useStore } from "../lib/store";
import { dateFr, dinars, entier } from "../lib/format";
import { PageHeader } from "../components/Layout";
import { Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ConfirmDialog } from "../components/ui/dialog";
import { EmptyState, InfoRow } from "../components/common";
import { VehiculeDialog } from "../components/forms";
import { useToast } from "../components/ui/toast";
import { StatutFacture } from "./DashboardPage";
import { NouvelleInterventionDialog } from "./AtelierPage";

export function VehiculeDetailPage() {
  const { id } = useParams();
  const { db, update } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [nouvelleIntervention, setNouvelleIntervention] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const v = db.vehicules.find((x) => x.id === id);
  if (!v) return <EmptyState icon={<Car />} title="Véhicule introuvable" action={<Button onClick={() => navigate("/vehicules")}>Retour</Button>} />;
  const client = db.clients.find((c) => c.id === v.clientId);
  const historique = db.factures.filter((f) => f.vehiculeId === v.id).sort((a, b) => b.date.localeCompare(a.date) || b.creeLe.localeCompare(a.creeLe));

  function supprimer() {
    update((d) => supprimerVehicule(d, v!.id));
    toast.success("Véhicule supprimé.");
    navigate("/vehicules");
  }

  return (
    <>
      <button onClick={() => navigate(-1)} className="mb-3 flex cursor-pointer items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="size-4" /> Retour
      </button>
      <PageHeader
        title={`${v.marque} ${v.modele}`.trim()}
        icon={<MarqueLogo marque={v.marque} size="lg" />}
        description={v.immatriculation}
        actions={
          <>
            <Button variant="outline" onClick={() => setEdit(true)}>
              <Pencil /> Modifier
            </Button>
            <Button variant="outline" onClick={() => setConfirm(true)}>
              <Trash2 /> Supprimer
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate(`/factures/nouvelle?client=${v.clientId}&vehicule=${v.id}`)}
              disabled={!client}
              title={client ? undefined : "Ce véhicule n'a plus de propriétaire : choisissez-en un avec Modifier."}
            >
              <FilePlus2 /> Nouvelle facture
            </Button>
            <Button onClick={() => setNouvelleIntervention(true)} disabled={!client}>
              <Wrench /> Nouvelle intervention
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-3 gap-6">
        <Card>
          <CardHeader title="Fiche du véhicule" />
          <CardBody className="py-2">
            <InfoRow
              label="Propriétaire"
              value={
                client ? (
                  <Link to={`/clients/${client.id}`} className="text-blue-700 hover:underline">
                    {client.nom}
                  </Link>
                ) : v.ancienProprietaire ? (
                  <span className="text-slate-500">{v.ancienProprietaire} (client supprimé)</span>
                ) : null
              }
            />
            <InfoRow label="Immatriculation" value={<span className="font-mono">{v.immatriculation}</span>} />
            <InfoRow label="Année" value={v.annee} />
            <InfoRow label="Couleur" value={v.couleur} />
            <InfoRow label="Kilométrage" value={v.kilometrage !== null ? `${entier(v.kilometrage)} km` : ""} />
            <InfoRow label="N° de châssis" value={v.vin} />
            {v.notes && <p className="mt-3 text-sm whitespace-pre-wrap text-slate-600">{v.notes}</p>}
          </CardBody>
        </Card>
        <Card className="col-span-2">
          <CardHeader title="Historique d'entretien" description={`${historique.length} intervention(s)`} />
          {historique.length === 0 ? (
            <EmptyState icon={<History />} title="Aucune intervention" text="Les factures de ce véhicule apparaîtront ici." />
          ) : (
            <ol className="divide-y divide-slate-100">
              {historique.map((f) => (
                <li key={f.id} className="cursor-pointer px-5 py-4 hover:bg-slate-50" onClick={() => navigate(`/factures/${f.id}`)}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="font-medium text-slate-900">{dateFr(f.date)}</span>
                      <span className="text-sm text-slate-500">{f.numero}</span>
                      {f.kilometrage !== null && <span className="text-sm text-slate-500">· {entier(f.kilometrage)} km</span>}
                      <StatutFacture f={f} />
                    </div>
                    <span className="font-medium">{dinars(f.totaux.totalTTC)}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{f.lignes.map((l) => l.designation).join(" · ")}</p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
      <VehiculeDialog open={edit} onClose={() => setEdit(false)} vehicule={v} />
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Supprimer ce véhicule ?"
        message={
          historique.length > 0
            ? `${v.immatriculation} sera supprimé. Ses ${historique.length} facture(s) gardent l'immatriculation, la marque et le modèle.`
            : `${v.immatriculation} sera supprimé définitivement.`
        }
        confirmLabel="Supprimer"
        destructive
        onConfirm={supprimer}
      />
      <NouvelleInterventionDialog open={nouvelleIntervention} onClose={() => setNouvelleIntervention(false)} onCreated={(id) => navigate(`/atelier/${id}`)} clientIdInitial={v.clientId || undefined} vehiculeIdInitial={v.id} />
    </>
  );
}
