// Formulaire de facture ou de devis.
// Facture : /factures/nouvelle, avec ?client=&vehicule=, ?intervention=, ?devis= ou ?refaire=<facture>.
// Devis : /devis/nouveau (mêmes ?client=, ?vehicule=, ?intervention=) et /devis/:id/modifier.

import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Plus, Save, ShieldCheck } from "lucide-react";
import { useStore } from "../lib/store";
import { apercuNumero, calculerTotaux, creerFacture, MODES_PAIEMENT, montantPaye, numeroUtilise, refaireFacture } from "../lib/billing";
import { apercuNumeroDevis, creerDevis, modifierDevis } from "../lib/atelier";
import { ajouterDuree, dateFr, dinars, montant } from "../lib/format";
import type { LigneFacture, ModePaiement, Paiement, UniteGarantie } from "../lib/types";
import { NOMBRE_INVALIDE, parseNumber, saisieInvalide, today } from "../lib/utils";
import { errorMessage } from "../lib/backend";
import { PageHeader } from "../components/Layout";
import { Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Field, Input, Select, Switch, Textarea } from "../components/ui/input";
import { ClientDialog, VehiculeDialog } from "../components/forms";
import { BoutonsAjout, LignesEditor, nouvelleLigne, validerLignes, versSaisie, type LigneSaisie } from "../components/LignesEditor";
import { useToast } from "../components/ui/toast";

type Mode = "facture" | "devis";
type ChoixPaiement = "complet" | "acompte" | "aucun";

/** Données de départ du formulaire, selon l'origine (intervention, devis, facture à refaire). */
interface Depart {
  clientId: string;
  vehiculeId: string;
  km: string;
  lignes: LigneFacture[];
  tvaActive?: boolean;
  tauxTva?: number;
  remise?: number;
  notes?: string;
  interventionId?: string;
  devisId?: string;
  refaire?: { id: string; numero: string; date: string; paiements: Paiement[] };
  garantie?: { active: boolean; duree: number; unite: UniteGarantie; limiteKm: number | null; conditions: string };
  validiteJours?: number;
  date?: string;
}

export function DocumentFormPage({ mode }: { mode: Mode }) {
  const { db, update } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const { id: devisEnEdition } = useParams();
  const p = db.parametres;

  // Origine du formulaire, calculée une seule fois.
  const depart = useMemo<Depart>(() => {
    const kmDe = (vid?: string | null) => db.vehicules.find((v) => v.id === vid)?.kilometrage?.toString() ?? "";
    const refaire = db.factures.find((f) => f.id === params.get("refaire"));
    if (mode === "facture" && refaire) {
      return {
        clientId: refaire.clientId,
        vehiculeId: refaire.vehiculeId ?? "",
        km: refaire.kilometrage?.toString() ?? "",
        lignes: refaire.lignes,
        tvaActive: refaire.tvaActive,
        tauxTva: refaire.tauxTva,
        remise: refaire.remise,
        notes: refaire.notes,
        garantie: refaire.garantie,
        date: refaire.date,
        refaire: { id: refaire.id, numero: refaire.numero, date: refaire.date, paiements: refaire.paiements },
      };
    }
    const devis = db.devis.find((x) => x.id === (mode === "devis" ? devisEnEdition : params.get("devis")));
    if (devis) {
      return {
        clientId: devis.clientId,
        vehiculeId: devis.vehiculeId ?? "",
        km: devis.kilometrage?.toString() ?? "",
        lignes: devis.lignes,
        tvaActive: devis.tvaActive,
        tauxTva: devis.tauxTva,
        remise: devis.remise,
        notes: devis.notes,
        devisId: devis.id,
        interventionId: devis.interventionId,
        validiteJours: devis.validiteJours,
        date: mode === "devis" ? devis.date : undefined,
      };
    }
    const inter = db.interventions.find((x) => x.id === params.get("intervention"));
    if (inter) {
      return {
        clientId: inter.clientId,
        vehiculeId: inter.vehiculeId ?? "",
        km: inter.kilometrage?.toString() ?? kmDe(inter.vehiculeId),
        lignes: inter.lignes,
        interventionId: inter.id,
      };
    }
    return { clientId: params.get("client") ?? "", vehiculeId: params.get("vehicule") ?? "", km: kmDe(params.get("vehicule")), lignes: [] };
  }, []);

  const [clientId, setClientId] = useState(db.clients.some((c) => c.id === depart.clientId) ? depart.clientId : "");
  const [vehiculeId, setVehiculeId] = useState(db.vehicules.some((v) => v.id === depart.vehiculeId) ? depart.vehiculeId : "");
  const [km, setKm] = useState(depart.km);
  const [date, setDate] = useState(depart.date ?? today());
  const [numero, setNumero] = useState(depart.refaire?.numero ?? ""); // vide = automatique
  const numeroPris = mode === "facture" && numero.trim() !== "" && numeroUtilise(db, numero, depart.refaire?.id);
  const [lignes, setLignes] = useState<LigneSaisie[]>(() =>
    depart.lignes.length ? depart.lignes.map(versSaisie) : [nouvelleLigne("service")],
  );
  const [remise, setRemise] = useState(depart.remise ? String(depart.remise) : "");
  const [tvaActive, setTvaActive] = useState(depart.tvaActive ?? false);
  const [tauxTva, setTauxTva] = useState(String(depart.tauxTva ?? p.tauxTvaDefaut));
  const [notes, setNotes] = useState(depart.notes ?? "");
  const [validite, setValidite] = useState(String(depart.validiteJours ?? p.validiteDevisJours));
  const [choixPaiement, setChoixPaiement] = useState<ChoixPaiement>("complet");
  const [acompte, setAcompte] = useState("");
  const [modePaiement, setModePaiement] = useState<ModePaiement>("especes");
  const g = depart.garantie;
  const [garantieActive, setGarantieActive] = useState(g?.active ?? true);
  const [duree, setDuree] = useState(String(g?.duree || p.garantieDureeDefaut));
  const [unite, setUnite] = useState<UniteGarantie>(g?.unite ?? p.garantieUniteDefaut);
  const [limiteKm, setLimiteKm] = useState(g?.limiteKm ? String(g.limiteKm) : "");
  const [conditions, setConditions] = useState(g?.conditions || p.conditionsGarantie);
  const [newClient, setNewClient] = useState(false);
  const [newCar, setNewCar] = useState(false);
  const [error, setError] = useState("");

  const clients = useMemo(() => [...db.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr")), [db.clients]);
  const vehicules = db.vehicules.filter((v) => v.clientId === clientId);
  const vehicule = db.vehicules.find((v) => v.id === vehiculeId);
  const totaux = calculerTotaux(
    lignes.map((l) => ({ id: l.id, type: l.type, designation: l.designation, quantite: parseNumber(l.quantite), prixUnitaire: parseNumber(l.prixUnitaire) })),
    parseNumber(remise),
    tvaActive,
    parseNumber(tauxTva),
  );
  const dejaPaye = depart.refaire ? montantPaye({ paiements: depart.refaire.paiements }) : 0;

  const titre =
    mode === "devis"
      ? devisEnEdition
        ? "Modifier le devis"
        : "Nouveau devis"
      : depart.refaire
        ? `Refaire la facture ${depart.refaire.numero}`
        : "Nouvelle facture";
  const numeroAffiche =
    mode === "devis"
      ? db.devis.find((x) => x.id === devisEnEdition)?.numero ?? apercuNumeroDevis(db, date)
      : numero.trim()
        ? numero.trim().toUpperCase()
        : apercuNumero(db, date);

  function enregistrer() {
    setError("");
    if (!clientId) return setError("Choisissez un client.");
    if (numeroPris) return setError(`Le numéro ${numero.trim().toUpperCase()} est déjà utilisé par une autre facture.`);
    const v = validerLignes(lignes, db);
    if ("erreur" in v) return setError(v.erreur);
    if (saisieInvalide(remise)) return setError(`Remise. ${NOMBRE_INVALIDE}`);
    if (tvaActive && (!tauxTva.trim() || saisieInvalide(tauxTva))) return setError(`Taux de TVA. ${NOMBRE_INVALIDE}`);
    if (saisieInvalide(km)) return setError(`Kilométrage. ${NOMBRE_INVALIDE}`);
    const commun = {
      date,
      clientId,
      vehiculeId: vehiculeId || null,
      kilometrage: km.trim() ? Math.round(parseNumber(km)) : null,
      lignes: v.lignes,
      tvaActive,
      tauxTva: parseNumber(tauxTva),
      remise: parseNumber(remise),
      notes,
      interventionId: depart.interventionId,
    };

    if (mode === "devis") {
      if (saisieInvalide(validite) || parseNumber(validite) <= 0) return setError(`Validité du devis. ${NOMBRE_INVALIDE}`);
      try {
        const id = update((d) => {
          const data = { ...commun, validiteJours: Math.round(parseNumber(validite)) };
          if (devisEnEdition) {
            modifierDevis(d, devisEnEdition, data);
            return devisEnEdition;
          }
          return creerDevis(d, data).id;
        });
        toast.success(devisEnEdition ? "Devis modifié." : "Devis enregistré.");
        navigate(`/devis/${id}`, { replace: true });
      } catch (e) {
        setError(errorMessage(e));
      }
      return;
    }

    if (garantieActive && saisieInvalide(duree)) return setError(`Durée de la garantie. ${NOMBRE_INVALIDE}`);
    if (garantieActive && saisieInvalide(limiteKm)) return setError(`Limite kilométrique. ${NOMBRE_INVALIDE}`);
    if (garantieActive && parseNumber(duree) <= 0) return setError("Indiquez la durée de la garantie.");
    if (choixPaiement === "acompte" && (saisieInvalide(acompte) || parseNumber(acompte) <= 0)) {
      return setError(`Montant reçu. ${NOMBRE_INVALIDE}`);
    }
    const paiements: Omit<Paiement, "id">[] = depart.refaire
      ? depart.refaire.paiements.map(({ id: _id, ...x }) => x)
      : choixPaiement === "complet"
        ? [{ date, montant: totaux.totalTTC, mode: modePaiement, note: "" }]
        : choixPaiement === "acompte"
          ? [{ date, montant: parseNumber(acompte), mode: modePaiement, note: "Acompte" }]
          : [];
    const input = {
      ...commun,
      numero,
      paiements,
      devisId: depart.devisId,
      garantie: {
        active: garantieActive,
        duree: Math.round(parseNumber(duree)),
        unite,
        limiteKm: limiteKm.trim() ? Math.round(parseNumber(limiteKm)) : null,
        conditions: conditions.trim(),
      },
    };
    try {
      const f = update((d) => (depart.refaire ? refaireFacture(d, depart.refaire.id, input) : creerFacture(d, input)));
      toast.success(`Facture ${f.numero} enregistrée.`);
      navigate(`/factures/${f.id}`, { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <>
      <button onClick={() => navigate(-1)} className="mb-3 flex cursor-pointer items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="size-4" /> Retour
      </button>
      <PageHeader title={titre} description={`Numéro : ${numeroAffiche}`} />
      {depart.interventionId && (
        <p className="mb-4 rounded-md bg-blue-50 px-4 py-2 text-sm text-blue-800">
          Rempli à partir de l'intervention {db.interventions.find((i) => i.id === depart.interventionId)?.numero}.
        </p>
      )}
      {depart.refaire && (
        <p className="mb-4 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-800">
          À l'enregistrement, l'ancienne facture {depart.refaire.numero} est remplacée par celle-ci, avec le même numéro.
          {dejaPaye > 0 && ` Les paiements déjà reçus (${dinars(dejaPaye)}) sont gardés.`}
        </p>
      )}

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 flex flex-col gap-6">
          <Card>
            <CardHeader title="Client et véhicule" />
            <CardBody className="grid grid-cols-2 gap-4">
              <Field label="Client" required className="col-span-2">
                <div className="flex gap-2">
                  <Select
                    value={clientId}
                    onChange={(e) => {
                      setClientId(e.target.value);
                      setVehiculeId("");
                      setKm("");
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
                      const v = db.vehicules.find((x) => x.id === e.target.value);
                      setKm(v?.kilometrage?.toString() ?? "");
                    }}
                  >
                    <option value="">— Sans véhicule —</option>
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
              <Field label="Kilométrage actuel">
                <Input inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} disabled={!vehiculeId} />
              </Field>
              <Field label="Date">
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value || today())} />
              </Field>
              {mode === "facture" ? (
                <Field
                  label="N° de facture"
                  error={numeroPris ? "Ce numéro est déjà utilisé par une autre facture." : undefined}
                  hint="Laissez vide pour le numéro automatique."
                >
                  <Input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder={apercuNumero(db, date)} />
                </Field>
              ) : (
                <Field label="Validité (jours)" hint={parseNumber(validite) > 0 ? `Jusqu'au ${dateFr(ajouterDuree(date, Math.round(parseNumber(validite)), "jours"))}` : undefined}>
                  <Input inputMode="numeric" value={validite} onChange={(e) => setValidite(e.target.value)} />
                </Field>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Prestations et pièces"
              description={tvaActive ? "Prix hors taxes" : undefined}
              actions={<BoutonsAjout onAdd={(t) => setLignes([...lignes, nouvelleLigne(t)])} />}
            />
            <CardBody>
              <LignesEditor lignes={lignes} onChange={setLignes} vehicule={vehicule} alerteStock={mode === "facture"} />
            </CardBody>
          </Card>

          {mode === "facture" && (
            <Card>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-emerald-600" /> Garantie
                  </span>
                }
                actions={<Switch checked={garantieActive} onChange={setGarantieActive} label={garantieActive ? "Incluse" : "Aucune"} />}
              />
              {garantieActive && (
                <CardBody className="grid grid-cols-3 gap-4">
                  <Field label="Durée" required>
                    <Input inputMode="numeric" value={duree} onChange={(e) => setDuree(e.target.value)} />
                  </Field>
                  <Field label="Unité">
                    <Select value={unite} onChange={(e) => setUnite(e.target.value as UniteGarantie)}>
                      <option value="jours">Jours</option>
                      <option value="mois">Mois</option>
                    </Select>
                  </Field>
                  <Field label="Limite kilométrique" hint="Optionnel, en km parcourus">
                    <Input inputMode="numeric" value={limiteKm} onChange={(e) => setLimiteKm(e.target.value)} placeholder="ex. 10 000" />
                  </Field>
                  <p className="col-span-3 -mt-1 text-sm text-slate-600">
                    Valable du {dateFr(date)} au{" "}
                    <strong>{parseNumber(duree) > 0 ? dateFr(ajouterDuree(date, Math.round(parseNumber(duree)), unite)) : "—"}</strong>
                  </p>
                  <Field label="Conditions" className="col-span-3">
                    <Textarea value={conditions} onChange={(e) => setConditions(e.target.value)} className="min-h-24" />
                  </Field>
                </CardBody>
              )}
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Card className="sticky top-20">
            <CardHeader title="Récapitulatif" />
            <CardBody className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <Switch checked={tvaActive} onChange={setTvaActive} label="Appliquer la TVA" />
                {tvaActive && (
                  <div className="flex items-center gap-1">
                    <Input className="h-8 w-16 text-right" inputMode="decimal" value={tauxTva} onChange={(e) => setTauxTva(e.target.value)} />
                    <span className="text-sm">%</span>
                  </div>
                )}
              </div>
              <Field label="Remise (DA)">
                <Input inputMode="decimal" value={remise} onChange={(e) => setRemise(e.target.value)} placeholder="0" />
              </Field>
              <div className="space-y-1.5 border-t border-slate-100 pt-4 text-sm">
                <Ligne label="Sous-total" value={dinars(totaux.sousTotal)} />
                {totaux.remise > 0 && <Ligne label="Remise" value={`− ${dinars(totaux.remise)}`} />}
                {tvaActive && (
                  <>
                    <Ligne label="Total HT" value={dinars(totaux.totalHT)} />
                    <Ligne label={`TVA ${montant(parseNumber(tauxTva))} %`} value={dinars(totaux.montantTva)} />
                  </>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>{tvaActive ? "Total TTC" : "Total à payer"}</span>
                  <span>{dinars(totaux.totalTTC)}</span>
                </div>
              </div>
              {mode === "facture" && !depart.refaire && (
                <div className="grid gap-3 rounded-lg border border-slate-200 p-3">
                  <Field label="Paiement">
                    <Select value={choixPaiement} onChange={(e) => setChoixPaiement(e.target.value as ChoixPaiement)}>
                      <option value="complet">Payée en totalité</option>
                      <option value="acompte">Acompte (paiement partiel)</option>
                      <option value="aucun">Non payée</option>
                    </Select>
                  </Field>
                  {choixPaiement === "acompte" && (
                    <Field label="Montant reçu (DA)" hint={parseNumber(acompte) > 0 ? `Reste à payer : ${dinars(Math.max(0, totaux.totalTTC - parseNumber(acompte)))}` : undefined}>
                      <Input inputMode="decimal" value={acompte} onChange={(e) => setAcompte(e.target.value)} />
                    </Field>
                  )}
                  {choixPaiement !== "aucun" && (
                    <Field label="Mode">
                      <Select value={modePaiement} onChange={(e) => setModePaiement(e.target.value as ModePaiement)}>
                        {Object.entries(MODES_PAIEMENT).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                </div>
              )}
              <Field label={`Notes (imprimées sur le ${mode === "devis" ? "devis" : "document"})`}>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              <Button onClick={enregistrer} className="w-full">
                <Save /> {mode === "devis" ? "Enregistrer le devis" : depart.refaire ? "Remplacer la facture" : "Enregistrer la facture"}
              </Button>
              {mode === "facture" && !depart.refaire && (
                <p className="text-xs text-slate-500">Pour corriger une facture enregistrée, utilisez « Refaire » sur sa page : elle garde son numéro.</p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <ClientDialog
        open={newClient}
        onClose={() => setNewClient(false)}
        onSaved={(c) => {
          setClientId(c.id);
          setVehiculeId("");
        }}
      />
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

function Ligne({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-slate-600">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
