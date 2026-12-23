import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, FilePlus2, FileSignature, FileText, Save, Trash2, Wrench } from "lucide-react";
import { useStore } from "../lib/store";
import { changerStatut, enregistrerTravaux, STATUTS, supprimerIntervention } from "../lib/atelier";
import { calculerTotaux } from "../lib/billing";
import { dateFr, dinars, entier } from "../lib/format";
import { cn, today } from "../lib/utils";
import { PageHeader } from "../components/Layout";
import { Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ConfirmDialog } from "../components/ui/dialog";
import { Field, Textarea } from "../components/ui/input";
import { EmptyState, InfoRow } from "../components/common";
import { BoutonsAjout, LignesEditor, nouvelleLigne, versLignes, versSaisie, type LigneSaisie } from "../components/LignesEditor";
import { MarqueLogo } from "../components/MarqueLogo";
import { useToast } from "../components/ui/toast";
import { StatutDevis } from "./DevisPage";

export function InterventionPage() {
  const { id } = useParams();
  const { db, update } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const i = db.interventions.find((x) => x.id === id);
  const [lignes, setLignes] = useState<LigneSaisie[]>([]);
  const [demande, setDemande] = useState("");
  const [notes, setNotes] = useState("");
  const [modifie, setModifie] = useState(false);
  const [confirmSuppr, setConfirmSuppr] = useState(false);

  useEffect(() => {
    if (!i) return;
    setLignes(i.lignes.map(versSaisie));
    setDemande(i.demande);
    setNotes(i.notes);
    setModifie(false);
    // Recharger seulement en changeant d'intervention, pas à chaque enregistrement.
  }, [id]); // eslint-disable-line

  if (!i) return <EmptyState icon={<Wrench />} title="Intervention introuvable" action={<Button onClick={() => navigate("/atelier")}>Retour</Button>} />;

  const vehicule = db.vehicules.find((v) => v.id === i.vehiculeId);
  const clientExiste = db.clients.some((c) => c.id === i.clientId);
  const facture = i.factureId ? db.factures.find((f) => f.id === i.factureId) : undefined;
  const devis = db.devis.filter((d) => d.interventionId === i.id).sort((a, b) => b.numero.localeCompare(a.numero));
  const total = calculerTotaux(versLignes(lignes), 0, false, 0).totalTTC;

  function sauver(silencieux = false) {
    update((d) => enregistrerTravaux(d, i!.id, versLignes(lignes), notes, demande));
    setModifie(false);
    if (!silencieux) toast.success("Travaux enregistrés.");
  }

  /** Enregistre les travaux puis ouvre le devis ou la facture pré-remplis. */
  function allerVers(chemin: string) {
    if (modifie) sauver(true);
    navigate(chemin);
  }

  const changer = (l: LigneSaisie[]) => {
    setLignes(l);
    setModifie(true);
  };

  return (
    <>
      <button onClick={() => (modifie ? (sauver(true), navigate(-1)) : navigate(-1))} className="mb-3 flex cursor-pointer items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="size-4" /> Retour
      </button>
      <PageHeader
        title={`${i.vehicule ? i.vehicule.immatriculation : "Intervention"} — ${i.client.nom}`}
        description={`${i.numero} · entré le ${dateFr(i.dateEntree)}${i.dateSortie ? ` · livré le ${dateFr(i.dateSortie)}` : ""}`}
        icon={i.vehicule ? <MarqueLogo marque={i.vehicule.marque} size="lg" /> : undefined}
        actions={
          <>
            <Button variant="outline" onClick={() => setConfirmSuppr(true)}>
              <Trash2 /> Supprimer
            </Button>
            <Button variant="outline" onClick={() => allerVers(`/devis/nouveau?intervention=${i.id}`)} disabled={!clientExiste}>
              <FileSignature /> Faire un devis
            </Button>
            {facture ? (
              <Button onClick={() => navigate(`/factures/${facture.id}`)}>
                <FileText /> Voir la facture {facture.numero}
              </Button>
            ) : (
              <Button onClick={() => allerVers(`/factures/nouvelle?intervention=${i.id}`)} disabled={!clientExiste}>
                <FilePlus2 /> Faire la facture
              </Button>
            )}
          </>
        }
      />

      {/* Avancement */}
      <div className="mb-6 flex gap-2">
        {STATUTS.map((s, idx) => {
          const actif = STATUTS.findIndex((x) => x.id === i.statut) >= idx;
          return (
            <button
              key={s.id}
              onClick={() => update((d) => changerStatut(d, i.id, s.id, today()))}
              className={cn(
                "flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors",
                actif ? "border-blue-700 bg-blue-700 text-white" : "border-slate-200 bg-white text-slate-500 hover:border-slate-300",
              )}
            >
              {actif && <Check className="size-4" />} {s.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 flex flex-col gap-6">
          <Card>
            <CardHeader
              title="Travaux et pièces"
              description="Les pièces ne sortent du stock qu'à la facture."
              actions={<BoutonsAjout onAdd={(t) => changer([...lignes, nouvelleLigne(t)])} />}
            />
            <CardBody className="flex flex-col gap-4">
              <LignesEditor lignes={lignes} onChange={changer} vehicule={vehicule} alerteStock />
              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <span className="text-sm text-slate-600">
                  Total estimé : <strong className="text-slate-900">{dinars(total)}</strong> (hors TVA et remise)
                </span>
                <Button onClick={() => sauver()} disabled={!modifie}>
                  <Save /> {modifie ? "Enregistrer les travaux" : "Enregistré"}
                </Button>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Demande du client et notes" />
            <CardBody className="grid gap-4">
              <Field label="Demande du client">
                <Textarea
                  value={demande}
                  onChange={(e) => {
                    setDemande(e.target.value);
                    setModifie(true);
                  }}
                />
              </Field>
              <Field label="Notes internes (non imprimées)">
                <Textarea
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    setModifie(true);
                  }}
                />
              </Field>
            </CardBody>
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Client et véhicule" />
            <CardBody className="py-2">
              <InfoRow
                label="Client"
                value={
                  clientExiste ? (
                    <Link to={`/clients/${i.clientId}`} className="text-blue-700 hover:underline">
                      {i.client.nom}
                    </Link>
                  ) : (
                    i.client.nom
                  )
                }
              />
              <InfoRow label="Téléphone" value={i.client.telephone} />
              <InfoRow
                label="Véhicule"
                value={
                  i.vehicule &&
                  (vehicule ? (
                    <Link to={`/vehicules/${vehicule.id}`} className="text-blue-700 hover:underline">
                      {i.vehicule.marque} {i.vehicule.modele}
                    </Link>
                  ) : (
                    `${i.vehicule.marque} ${i.vehicule.modele}`
                  ))
                }
              />
              <InfoRow label="Kilométrage" value={i.kilometrage !== null ? `${entier(i.kilometrage)} km` : ""} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Devis et facture" />
            <CardBody className="py-2">
              {devis.length === 0 && !facture && <p className="py-2 text-sm text-slate-500">Aucun devis ni facture pour l'instant.</p>}
              {devis.map((d) => (
                <Link key={d.id} to={`/devis/${d.id}`} className="flex items-center justify-between border-b border-slate-100 py-2 text-sm last:border-0 hover:text-blue-700">
                  <span>
                    {d.numero} · {dinars(d.totaux.totalTTC)}
                  </span>
                  <StatutDevis dv={d} />
                </Link>
              ))}
              {facture && (
                <Link to={`/factures/${facture.id}`} className="flex items-center justify-between py-2 text-sm hover:text-blue-700">
                  <span>
                    Facture {facture.numero} · {dinars(facture.totaux.totalTTC)}
                  </span>
                </Link>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
      <ConfirmDialog
        open={confirmSuppr}
        onClose={() => setConfirmSuppr(false)}
        title={`Supprimer l'intervention ${i.numero} ?`}
        message="L'intervention sera supprimée. Les devis et la facture déjà faits restent en place."
        confirmLabel="Supprimer"
        destructive
        onConfirm={() => {
          update((d) => supprimerIntervention(d, i.id));
          toast.success("Intervention supprimée.");
          navigate("/atelier");
        }}
      />
    </>
  );
}
