import { useState } from "react";
import { resteAPayer } from "../lib/billing";
import { supprimerClient } from "../lib/suppression";
import { MarqueLogo } from "../components/MarqueLogo";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Car, FilePlus2, Wrench, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "../lib/store";
import { dateFr, dinars, entier } from "../lib/format";
import { PageHeader } from "../components/Layout";
import { Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ConfirmDialog } from "../components/ui/dialog";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState, InfoRow } from "../components/common";
import { ClientDialog, VehiculeDialog } from "../components/forms";
import { useToast } from "../components/ui/toast";
import { StatutFacture } from "./DashboardPage";
import { NouvelleInterventionDialog } from "./AtelierPage";

export function ClientDetailPage() {
  const { id } = useParams();
  const { db, update } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [addCar, setAddCar] = useState(false);
  const [nouvelleIntervention, setNouvelleIntervention] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const client = db.clients.find((c) => c.id === id);
  if (!client) return <EmptyState icon={<FileText />} title="Client introuvable" action={<Button onClick={() => navigate("/clients")}>Retour</Button>} />;

  const vehicules = db.vehicules.filter((v) => v.clientId === client.id);
  const factures = db.factures.filter((f) => f.clientId === client.id).sort((a, b) => b.creeLe.localeCompare(a.creeLe));
  const total = factures.filter((f) => !f.annulee).reduce((s, f) => s + f.totaux.totalTTC, 0);
  const du = factures.reduce((s, f) => s + resteAPayer(f), 0);

  function supprimer() {
    update((d) => supprimerClient(d, client!.id));
    toast.success("Client supprimé.");
    navigate("/clients");
  }

  return (
    <>
      <button onClick={() => navigate("/clients")} className="mb-3 flex cursor-pointer items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="size-4" /> Clients
      </button>
      <PageHeader
        title={client.nom}
        description={`Client depuis le ${dateFr(client.creeLe)}`}
        actions={
          <>
            <Button variant="outline" onClick={() => setEdit(true)}>
              <Pencil /> Modifier
            </Button>
            <Button variant="outline" onClick={() => setConfirm(true)}>
              <Trash2 /> Supprimer
            </Button>
            <Button variant="outline" onClick={() => navigate(`/factures/nouvelle?client=${client.id}`)}>
              <FilePlus2 /> Nouvelle facture
            </Button>
            <Button onClick={() => setNouvelleIntervention(true)}>
              <Wrench /> Nouvelle intervention
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-3 gap-6">
        <Card>
          <CardHeader title="Coordonnées" />
          <CardBody className="py-2">
            <InfoRow label="Téléphone" value={client.telephone} />
            <InfoRow label="Adresse" value={client.adresse} />
            <InfoRow label="Total facturé" value={dinars(total)} />
            <InfoRow
              label="Reste dû"
              value={<span className={du > 0 ? "text-amber-700" : undefined}>{dinars(du)}</span>}
            />
            {client.notes && <p className="mt-3 text-sm whitespace-pre-wrap text-slate-600">{client.notes}</p>}
          </CardBody>
        </Card>
        <Card className="col-span-2">
          <CardHeader
            title="Véhicules"
            actions={
              <Button size="sm" variant="outline" onClick={() => setAddCar(true)}>
                <Plus /> Ajouter
              </Button>
            }
          />
          {vehicules.length === 0 ? (
            <EmptyState icon={<Car />} title="Aucun véhicule" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Immatriculation</Th>
                  <Th>Véhicule</Th>
                  <Th>Année</Th>
                  <Th className="text-right">Kilométrage</Th>
                </tr>
              </thead>
              <tbody>
                {vehicules.map((v) => (
                  <Tr key={v.id} onClick={() => navigate(`/vehicules/${v.id}`)}>
                    <Td className="font-mono font-medium text-slate-900">{v.immatriculation}</Td>
                    <Td>
                      <span className="flex items-center gap-2">
                        <MarqueLogo marque={v.marque} size="sm" />
                        {v.marque} {v.modele}
                      </span>
                    </Td>
                    <Td>{v.annee}</Td>
                    <Td className="text-right">{v.kilometrage !== null ? `${entier(v.kilometrage)} km` : ""}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card className="col-span-3">
          <CardHeader title="Factures" description={`${factures.length} facture(s)`} />
          {factures.length === 0 ? (
            <EmptyState icon={<FileText />} title="Aucune facture" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>N°</Th>
                  <Th>Date</Th>
                  <Th>Véhicule</Th>
                  <Th className="text-right">Total</Th>
                  <Th>Statut</Th>
                </tr>
              </thead>
              <tbody>
                {factures.map((f) => (
                  <Tr key={f.id} onClick={() => navigate(`/factures/${f.id}`)}>
                    <Td className="font-medium text-slate-900">{f.numero}</Td>
                    <Td>{dateFr(f.date)}</Td>
                    <Td>{f.vehicule ? `${f.vehicule.immatriculation} — ${f.vehicule.marque} ${f.vehicule.modele}` : "—"}</Td>
                    <Td className="text-right font-medium">{dinars(f.totaux.totalTTC)}</Td>
                    <Td>
                      <StatutFacture f={f} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
      <ClientDialog open={edit} onClose={() => setEdit(false)} client={client} />
      <VehiculeDialog open={addCar} onClose={() => setAddCar(false)} clientId={client.id} />
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Supprimer ce client ?"
        message={
          <>
            <p>{client.nom} sera supprimé définitivement.</p>
            {(factures.length > 0 || vehicules.length > 0) && (
              <p className="mt-2">
                {factures.length > 0 && `Ses ${factures.length} facture(s) gardent son nom et son téléphone. `}
                {vehicules.length > 0 && `Ses ${vehicules.length} véhicule(s) restent enregistrés, avec son nom comme ancien propriétaire.`}
              </p>
            )}
          </>
        }
        confirmLabel="Supprimer"
        destructive
        onConfirm={supprimer}
      />
      <NouvelleInterventionDialog open={nouvelleIntervention} onClose={() => setNouvelleIntervention(false)} onCreated={(id) => navigate(`/atelier/${id}`)} clientIdInitial={client.id || undefined} />
    </>
  );
}
