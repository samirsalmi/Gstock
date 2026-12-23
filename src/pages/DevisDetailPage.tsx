import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, FileSignature, FileText, Loader2, Pencil, Printer, Trash2, XCircle } from "lucide-react";
import { useStore } from "../lib/store";
import { supprimerDevis } from "../lib/atelier";
import { ajouterDuree, dateFr, dinars, entier, montant } from "../lib/format";
import { imprimerDevis } from "../lib/pdf";
import { errorMessage } from "../lib/backend";
import { PageHeader } from "../components/Layout";
import { Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ConfirmDialog } from "../components/ui/dialog";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState, InfoRow } from "../components/common";
import { useToast } from "../components/ui/toast";
import { StatutDevis } from "./DevisPage";

export function DevisDetailPage() {
  const { id } = useParams();
  const { db, info, update } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirmSuppr, setConfirmSuppr] = useState(false);

  const dv = db.devis.find((x) => x.id === id);
  if (!dv) return <EmptyState icon={<FileSignature />} title="Devis introuvable" action={<Button onClick={() => navigate("/devis")}>Retour</Button>} />;
  const facture = dv.factureId ? db.factures.find((f) => f.id === dv.factureId) : undefined;
  const inter = dv.interventionId ? db.interventions.find((i) => i.id === dv.interventionId) : undefined;

  async function print() {
    setBusy(true);
    try {
      const path = await imprimerDevis(dv!, info.shopName, db.parametres);
      toast.success(`PDF enregistré : ${path}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const setStatut = (statut: "en_attente" | "refuse") =>
    update((d) => {
      d.devis.find((x) => x.id === dv.id)!.statut = statut;
    });

  return (
    <>
      <button onClick={() => navigate(-1)} className="mb-3 flex cursor-pointer items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="size-4" /> Retour
      </button>
      <PageHeader
        title={`Devis ${dv.numero}`}
        description={`du ${dateFr(dv.date)}, valable jusqu'au ${dateFr(ajouterDuree(dv.date, dv.validiteJours, "jours"))}`}
        actions={
          <>
            <Button variant="outline" onClick={() => navigate(`/devis/${dv.id}/modifier`)}>
              <Pencil /> Modifier
            </Button>
            {dv.statut !== "refuse" && !facture && (
              <Button variant="outline" onClick={() => setStatut("refuse")}>
                <XCircle /> Refusé
              </Button>
            )}
            {dv.statut === "refuse" && (
              <Button variant="outline" onClick={() => setStatut("en_attente")}>
                Remettre en attente
              </Button>
            )}
            <Button variant="outline" onClick={() => setConfirmSuppr(true)}>
              <Trash2 /> Supprimer
            </Button>
            <Button variant="outline" onClick={print} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Printer />} Imprimer le devis
            </Button>
            {facture ? (
              <Button onClick={() => navigate(`/factures/${facture.id}`)}>
                <FileText /> Voir la facture {facture.numero}
              </Button>
            ) : (
              <Button onClick={() => navigate(`/factures/nouvelle?devis=${dv.id}`)} disabled={!db.clients.some((c) => c.id === dv.clientId)}>
                <CheckCircle2 /> Accepté : faire la facture
              </Button>
            )}
          </>
        }
      />
      <div className="grid grid-cols-3 gap-6">
        <Card className="col-span-2">
          <CardHeader title="Détail" actions={<StatutDevis dv={dv} />} />
          <Table>
            <thead>
              <tr>
                <Th>Désignation</Th>
                <Th>Type</Th>
                <Th className="text-right">Qté</Th>
                <Th className="text-right">P.U.</Th>
                <Th className="text-right">Montant</Th>
              </tr>
            </thead>
            <tbody>
              {dv.lignes.map((l) => (
                <Tr key={l.id}>
                  <Td className="text-slate-900">
                    {l.designation}
                    {l.reference && <span className="ml-2 text-xs text-slate-400">{l.reference}</span>}
                  </Td>
                  <Td>{l.type === "service" ? "Service" : "Pièce"}</Td>
                  <Td className="text-right">{l.quantite}</Td>
                  <Td className="text-right">{montant(l.prixUnitaire)}</Td>
                  <Td className="text-right font-medium">{montant(l.quantite * l.prixUnitaire)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <CardBody className="ml-auto w-80 space-y-1.5 text-sm">
            {(dv.totaux.remise > 0 || dv.tvaActive) && <Row label="Sous-total" value={dinars(dv.totaux.sousTotal)} />}
            {dv.totaux.remise > 0 && <Row label="Remise" value={`− ${dinars(dv.totaux.remise)}`} />}
            {dv.tvaActive && (
              <>
                <Row label="Total HT" value={dinars(dv.totaux.totalHT)} />
                <Row label={`TVA ${montant(dv.tauxTva)} %`} value={dinars(dv.totaux.montantTva)} />
              </>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold">
              <span>{dv.tvaActive ? "Total TTC" : "Total"}</span>
              <span>{dinars(dv.totaux.totalTTC)}</span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Client et véhicule" />
          <CardBody className="py-2">
            <InfoRow label="Client" value={dv.client.nom} />
            <InfoRow label="Téléphone" value={dv.client.telephone} />
            <InfoRow label="Véhicule" value={dv.vehicule ? `${dv.vehicule.immatriculation} — ${dv.vehicule.marque} ${dv.vehicule.modele}` : ""} />
            <InfoRow label="Kilométrage" value={dv.kilometrage !== null ? `${entier(dv.kilometrage)} km` : ""} />
            {inter && (
              <InfoRow
                label="Intervention"
                value={
                  <Link to={`/atelier/${inter.id}`} className="text-blue-700 hover:underline">
                    {inter.numero}
                  </Link>
                }
              />
            )}
            {dv.notes && <p className="mt-3 text-sm whitespace-pre-wrap text-slate-600">{dv.notes}</p>}
          </CardBody>
        </Card>
      </div>
      <ConfirmDialog
        open={confirmSuppr}
        onClose={() => setConfirmSuppr(false)}
        title={`Supprimer le devis ${dv.numero} ?`}
        message="Le devis sera supprimé définitivement. Une facture faite à partir de ce devis reste en place."
        confirmLabel="Supprimer"
        destructive
        onConfirm={() => {
          update((d) => supprimerDevis(d, dv.id));
          toast.success("Devis supprimé.");
          navigate("/devis");
        }}
      />
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-slate-600">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
