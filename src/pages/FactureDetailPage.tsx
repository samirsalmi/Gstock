import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Ban, FilePen, FileText, Loader2, Pencil, Plus, Printer, ShieldCheck, Trash2, Wallet, X } from "lucide-react";
import { useStore } from "../lib/store";
import { ajouterPaiement, annulerFacture, changerNumero, MODES_PAIEMENT, montantPaye, numeroGarantiePour, numeroUtilise, resteAPayer, supprimerPaiement } from "../lib/billing";
import type { ModePaiement } from "../lib/types";
import { NOMBRE_INVALIDE, parseNumber, saisieInvalide, today } from "../lib/utils";
import { Select } from "../components/ui/input";
import { supprimerFacture } from "../lib/suppression";
import { ajouterDuree, dateFr, dinars, entier, montant } from "../lib/format";
import { imprimer } from "../lib/pdf";
import { errorMessage } from "../lib/backend";
import { PageHeader } from "../components/Layout";
import { Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { ConfirmDialog, Dialog } from "../components/ui/dialog";
import { Field, Input } from "../components/ui/input";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { EmptyState, InfoRow } from "../components/common";
import { useToast } from "../components/ui/toast";
import { StatutFacture } from "./DashboardPage";

export function FactureDetailPage() {
  const { id } = useParams();
  const { db, info, update } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [confirmSuppr, setConfirmSuppr] = useState(false);
  const [nouveauNumero, setNouveauNumero] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "facture" | "garantie">("");

  const f = db.factures.find((x) => x.id === id);
  if (!f) return <EmptyState icon={<FileText />} title="Facture introuvable" action={<Button onClick={() => navigate("/factures")}>Retour</Button>} />;

  async function print(type: "facture" | "garantie") {
    setBusy(type);
    try {
      const path = await imprimer(type, f!, info.shopName, db.parametres);
      toast.success(`PDF enregistré : ${path}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy("");
    }
  }

  const g = f.garantie;

  return (
    <>
      <button onClick={() => navigate(-1)} className="mb-3 flex cursor-pointer items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="size-4" /> Retour
      </button>
      <PageHeader
        title={`Facture ${f.numero}`}
        description={`du ${dateFr(f.date)}`}
        actions={
          <>
            {!f.annulee && (
              <>
                <Button variant="outline" onClick={() => navigate(`/factures/nouvelle?refaire=${f.id}`)} title="Corriger la facture en gardant son numéro">
                  <FilePen /> Refaire
                </Button>
                <Button variant="outline" onClick={() => setConfirm(true)}>
                  <Ban /> Annuler la facture
                </Button>
              </>
            )}
            <Button variant="outline" onClick={() => setNouveauNumero(f.numero)}>
              <Pencil /> Changer le n°
            </Button>
            <Button variant="outline" onClick={() => setConfirmSuppr(true)}>
              <Trash2 /> Supprimer
            </Button>
            {g.active && (
              <Button variant="outline" onClick={() => print("garantie")} disabled={!!busy}>
                {busy === "garantie" ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Imprimer la garantie
              </Button>
            )}
            <Button onClick={() => print("facture")} disabled={!!busy}>
              {busy === "facture" ? <Loader2 className="animate-spin" /> : <Printer />} Imprimer la facture
            </Button>
          </>
        }
      />
      {f.annulee && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Facture annulée le {dateFr(f.annuleeLe)}. Les pièces ont été remises en stock.
        </div>
      )}
      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 flex flex-col gap-6">
          <Card>
            <CardHeader title="Détail" actions={<StatutFacture f={f} />} />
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
                {f.lignes.map((l) => (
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
              {(f.totaux.remise > 0 || f.tvaActive) && <Row label="Sous-total" value={dinars(f.totaux.sousTotal)} />}
              {f.totaux.remise > 0 && <Row label="Remise" value={`− ${dinars(f.totaux.remise)}`} />}
              {f.tvaActive && (
                <>
                  <Row label="Total HT" value={dinars(f.totaux.totalHT)} />
                  <Row label={`TVA ${montant(f.tauxTva)} %`} value={dinars(f.totaux.montantTva)} />
                </>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold">
                <span>{f.tvaActive ? "Total TTC" : "Total"}</span>
                <span>{dinars(f.totaux.totalTTC)}</span>
              </div>
            </CardBody>
          </Card>
          {f.notes && (
            <Card>
              <CardHeader title="Notes" />
              <CardBody className="text-sm whitespace-pre-wrap text-slate-700">{f.notes}</CardBody>
            </Card>
          )}
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Client et véhicule" />
            <CardBody className="py-2">
              <InfoRow
                label="Client"
                value={
                  db.clients.some((c) => c.id === f.clientId) ? (
                    <Link to={`/clients/${f.clientId}`} className="text-blue-700 hover:underline">
                      {f.client.nom}
                    </Link>
                  ) : (
                    f.client.nom
                  )
                }
              />
              <InfoRow label="Téléphone" value={f.client.telephone} />
              <InfoRow
                label="Véhicule"
                value={
                  f.vehicule && f.vehiculeId && db.vehicules.some((x) => x.id === f.vehiculeId) ? (
                    <Link to={`/vehicules/${f.vehiculeId}`} className="text-blue-700 hover:underline">
                      {f.vehicule.immatriculation}
                    </Link>
                  ) : (
                    f.vehicule?.immatriculation
                  )
                }
              />
              {f.vehicule && <InfoRow label="Modèle" value={`${f.vehicule.marque} ${f.vehicule.modele}`} />}
              <InfoRow label="Kilométrage" value={f.kilometrage !== null ? `${entier(f.kilometrage)} km` : ""} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-emerald-600" /> Garantie
                </span>
              }
            />
            <CardBody className="py-2">
              {g.active ? (
                <>
                  <InfoRow label="N°" value={f.numeroGarantie} />
                  <InfoRow label="Durée" value={`${g.duree} ${g.unite}`} />
                  <InfoRow label="Valable jusqu'au" value={dateFr(ajouterDuree(f.date, g.duree, g.unite))} />
                  {g.limiteKm && <InfoRow label="Limite" value={`${entier(g.limiteKm)} km`} />}
                </>
              ) : (
                <p className="py-2 text-sm text-slate-500">Pas de garantie sur cette facture.</p>
              )}
            </CardBody>
          </Card>
          <PaiementsCard factureId={f.id} />
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Annuler la facture ${f.numero} ?`}
        message="Les pièces seront remises en stock. Le numéro reste utilisé et la facture restera visible comme annulée. Cette action est définitive."
        confirmLabel="Annuler la facture"
        destructive
        onConfirm={() => {
          update((d) => annulerFacture(d, f.id));
          toast.success("Facture annulée.");
        }}
      />
      <Dialog
        open={nouveauNumero !== null}
        onClose={() => setNouveauNumero(null)}
        title="Changer le numéro de la facture"
        description={`Numéro actuel : ${f.numero}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setNouveauNumero(null)}>
              Annuler
            </Button>
            <Button
              disabled={!nouveauNumero?.trim() || numeroUtilise(db, nouveauNumero ?? "", f.id)}
              onClick={() => {
                try {
                  update((d) => changerNumero(d, f.id, nouveauNumero ?? ""));
                  toast.success("Numéro modifié.");
                  setNouveauNumero(null);
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            >
              Enregistrer
            </Button>
          </>
        }
      >
        <Field
          label="Nouveau numéro"
          error={nouveauNumero && numeroUtilise(db, nouveauNumero, f.id) ? "Ce numéro est déjà utilisé par une autre facture." : undefined}
          hint={nouveauNumero?.trim() ? `La garantie prendra le numéro ${numeroGarantiePour(nouveauNumero.trim().toUpperCase())}.` : undefined}
        >
          <Input autoFocus value={nouveauNumero ?? ""} onChange={(e) => setNouveauNumero(e.target.value)} />
        </Field>
      </Dialog>
      <ConfirmDialog
        open={confirmSuppr}
        onClose={() => setConfirmSuppr(false)}
        title={`Supprimer la facture ${f.numero} ?`}
        message={
          <>
            <p>
              La facture et sa garantie disparaissent définitivement.
              {!f.annulee && f.lignes.some((l) => l.type === "piece") && " Ses pièces sont remises en stock."}
            </p>
          </>
        }
        confirmLabel="Supprimer définitivement"
        destructive
        onConfirm={() => {
          update((d) => supprimerFacture(d, f.id));
          toast.success(`Facture ${f.numero} supprimée.`);
          navigate("/factures");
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

function PaiementsCard({ factureId }: { factureId: string }) {
  const { db, update } = useStore();
  const toast = useToast();
  const f = db.factures.find((x) => x.id === factureId)!;
  const reste = resteAPayer(f);
  const [ouvert, setOuvert] = useState(false);
  const [mnt, setMnt] = useState("");
  const [mode, setMode] = useState<ModePaiement>("especes");
  const [date, setDate] = useState(today());
  const [err, setErr] = useState("");

  function ajouter() {
    if (saisieInvalide(mnt) || parseNumber(mnt) <= 0) return setErr(NOMBRE_INVALIDE);
    try {
      update((d) => ajouterPaiement(d, factureId, { date, montant: parseNumber(mnt), mode, note: "" }));
      toast.success("Paiement enregistré.");
      setOuvert(false);
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Wallet className="size-4 text-blue-700" /> Paiements
          </span>
        }
        actions={
          !f.annulee &&
          reste > 0 &&
          !ouvert && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setMnt(String(reste));
                setDate(today());
                setErr("");
                setOuvert(true);
              }}
            >
              <Plus /> Ajouter
            </Button>
          )
        }
      />
      <CardBody className="py-2">
        {f.paiements.length === 0 && <p className="py-2 text-sm text-slate-500">Aucun paiement reçu.</p>}
        {f.paiements.map((p) => (
          <div key={p.id} className="flex items-center gap-2 border-b border-slate-100 py-2 text-sm last:border-0">
            <span className="w-20 text-slate-500">{dateFr(p.date)}</span>
            <span className="flex-1 text-slate-600">
              {MODES_PAIEMENT[p.mode]}
              {p.note && <span className="text-slate-400"> · {p.note}</span>}
            </span>
            <span className="font-medium">{dinars(p.montant)}</span>
            <Button size="icon" variant="ghost" title="Retirer ce paiement" onClick={() => update((d) => supprimerPaiement(d, factureId, p.id))}>
              <X />
            </Button>
          </div>
        ))}
        <InfoRow label="Payé" value={dinars(montantPaye(f))} />
        <InfoRow label="Reste à payer" value={<span className={reste > 0 ? "text-amber-700" : "text-emerald-700"}>{dinars(reste)}</span>} />
        {ouvert && (
          <div className="mt-3 grid gap-3 rounded-lg border border-slate-200 p-3">
            <Field label="Montant (DA)" error={err}>
              <Input autoFocus inputMode="decimal" value={mnt} onChange={(e) => setMnt(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mode">
                <Select value={mode} onChange={(e) => setMode(e.target.value as ModePaiement)}>
                  {Object.entries(MODES_PAIEMENT).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Date">
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value || today())} />
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setOuvert(false)}>
                Annuler
              </Button>
              <Button size="sm" onClick={ajouter}>
                Enregistrer
              </Button>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
