import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Package, Plus, Save, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { useStore } from "../lib/store";
import { apercuNumero, calculerTotaux, creerFacture, numeroUtilise, totalLigne } from "../lib/billing";
import { ajouterDuree, dateFr, dinars, montant } from "../lib/format";
import type { LigneFacture, TypeLigne, UniteGarantie } from "../lib/types";
import { lireNombre, NOMBRE_INVALIDE, parseNumber, saisieInvalide, today, uid } from "../lib/utils";
import { errorMessage } from "../lib/backend";
import { compatibilite } from "../lib/listes";
import type { Piece } from "../lib/types";
import { PageHeader } from "../components/Layout";
import { Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Field, Input, Select, Switch, Textarea } from "../components/ui/input";
import { ClientDialog, VehiculeDialog } from "../components/forms";
import { useToast } from "../components/ui/toast";

/** Ligne en cours de saisie (champs texte pour une saisie libre). */
interface LigneSaisie {
  id: string;
  type: TypeLigne;
  pieceId: string;
  reference: string;
  designation: string;
  quantite: string;
  prixUnitaire: string;
}

function nouvelleLigne(type: TypeLigne): LigneSaisie {
  return { id: uid(), type, pieceId: "", reference: "", designation: "", quantite: "1", prixUnitaire: "" };
}

export function NouvelleFacturePage() {
  const { db, update } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const p = db.parametres;

  const [clientId, setClientId] = useState(params.get("client") ?? "");
  const [vehiculeId, setVehiculeId] = useState(params.get("vehicule") ?? "");
  const [km, setKm] = useState(() => {
    const v = db.vehicules.find((x) => x.id === params.get("vehicule"));
    return v?.kilometrage?.toString() ?? "";
  });
  const [date, setDate] = useState(today());
  const [numero, setNumero] = useState(""); // vide = automatique
  const numeroPris = numero.trim() !== "" && numeroUtilise(db, numero);
  const [lignes, setLignes] = useState<LigneSaisie[]>([nouvelleLigne("service")]);
  const [remise, setRemise] = useState("");
  const [tvaActive, setTvaActive] = useState(false);
  const [tauxTva, setTauxTva] = useState(String(p.tauxTvaDefaut));
  const [payee, setPayee] = useState(true);
  const [notes, setNotes] = useState("");
  const [garantieActive, setGarantieActive] = useState(true);
  const [duree, setDuree] = useState(String(p.garantieDureeDefaut));
  const [unite, setUnite] = useState<UniteGarantie>(p.garantieUniteDefaut);
  const [limiteKm, setLimiteKm] = useState("");
  const [conditions, setConditions] = useState(p.conditionsGarantie);
  const [newClient, setNewClient] = useState(false);
  const [newCar, setNewCar] = useState(false);
  const [error, setError] = useState("");

  const clients = useMemo(() => [...db.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr")), [db.clients]);
  const vehicules = db.vehicules.filter((v) => v.clientId === clientId);
  const pieces = useMemo(() => [...db.pieces].sort((a, b) => a.designation.localeCompare(b.designation, "fr")), [db.pieces]);
  // Avec un véhicule choisi : d'abord les pièces prévues pour lui, puis les universelles, puis les autres.
  const vehicule = db.vehicules.find((v) => v.id === vehiculeId);
  const groupes = useMemo(() => {
    if (!vehicule) return null;
    const g: Record<"compatible" | "universelle" | "autre", Piece[]> = { compatible: [], universelle: [], autre: [] };
    for (const pc of pieces) g[compatibilite(pc, vehicule.marque, vehicule.modele)].push(pc);
    return [
      { label: `Compatibles avec ${vehicule.marque} ${vehicule.modele}`.trim(), items: g.compatible },
      { label: "Pièces universelles", items: g.universelle },
      { label: "Autres véhicules", items: g.autre },
    ].filter((x) => x.items.length > 0);
  }, [pieces, vehicule]);

  const lignesNum: LigneFacture[] = lignes.map((l) => ({
    id: l.id,
    type: l.type,
    pieceId: l.pieceId || undefined,
    reference: l.reference || undefined,
    designation: l.designation,
    quantite: parseNumber(l.quantite),
    prixUnitaire: parseNumber(l.prixUnitaire),
  }));
  const totaux = calculerTotaux(lignesNum, parseNumber(remise), tvaActive, parseNumber(tauxTva));

  function setLigne(id: string, patch: Partial<LigneSaisie>) {
    setLignes((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  function choisirPiece(id: string, pieceId: string) {
    const piece = db.pieces.find((x) => x.id === pieceId);
    setLigne(id, {
      pieceId,
      reference: piece?.reference ?? "",
      designation: piece?.designation ?? "",
      prixUnitaire: piece ? String(piece.prixVente) : "",
    });
  }

  /** Avertissement si une pièce passe sous zéro (la facture reste possible). */
  function alerteStock(l: LigneSaisie): string | null {
    if (l.type !== "piece" || !l.pieceId) return null;
    const piece = db.pieces.find((x) => x.id === l.pieceId);
    if (!piece) return null;
    const demande = lignes.filter((x) => x.pieceId === l.pieceId).reduce((s, x) => s + parseNumber(x.quantite), 0);
    return demande > piece.quantite ? `Stock insuffisant : ${piece.quantite} disponible(s)` : null;
  }

  function enregistrer() {
    setError("");
    if (!clientId) return setError("Choisissez un client.");
    if (numeroPris) return setError(`Le numéro ${numero.trim().toUpperCase()} est déjà utilisé par une autre facture.`);
    // Seules les lignes de service entièrement vides sont ignorées ; toute autre ligne doit être complète.
    const vide = (l: LigneSaisie) => l.type === "service" && !l.designation.trim() && !l.prixUnitaire.trim();
    if (lignes.every(vide)) return setError("Ajoutez au moins une ligne avec une désignation et un prix.");
    for (const [i, l] of lignes.entries()) {
      if (vide(l)) continue;
      const n = `Ligne ${i + 1} : `;
      if (l.type === "piece" && !l.pieceId) return setError(`${n}choisissez la pièce dans le stock.`);
      if (!l.designation.trim()) return setError(`${n}la désignation est vide.`);
      if (saisieInvalide(l.quantite)) return setError(`${n}quantité. ${NOMBRE_INVALIDE}`);
      if (parseNumber(l.quantite) <= 0) return setError(`${n}la quantité doit être supérieure à 0.`);
      if (!l.prixUnitaire.trim()) return setError(`${n}indiquez le prix (0 si c'est gratuit).`);
      if ((lireNombre(l.prixUnitaire) ?? 0) < 0) return setError(`${n}le prix ne peut pas être négatif. Utilisez la remise.`);
      if (saisieInvalide(l.prixUnitaire)) return setError(`${n}prix. ${NOMBRE_INVALIDE}`);
    }
    const valides = lignesNum.filter((_, i) => !vide(lignes[i]));
    if (saisieInvalide(remise)) return setError(`Remise. ${NOMBRE_INVALIDE}`);
    if (tvaActive && (!tauxTva.trim() || saisieInvalide(tauxTva))) return setError(`Taux de TVA. ${NOMBRE_INVALIDE}`);
    if (saisieInvalide(km)) return setError(`Kilométrage. ${NOMBRE_INVALIDE}`);
    if (garantieActive && saisieInvalide(duree)) return setError(`Durée de la garantie. ${NOMBRE_INVALIDE}`);
    if (garantieActive && saisieInvalide(limiteKm)) return setError(`Limite kilométrique. ${NOMBRE_INVALIDE}`);
    if (garantieActive && parseNumber(duree) <= 0) return setError("Indiquez la durée de la garantie.");
    try {
      const f = update((d) =>
        creerFacture(d, {
          date,
          numero,
          clientId,
          vehiculeId: vehiculeId || null,
          kilometrage: km.trim() ? Math.round(parseNumber(km)) : null,
          lignes: valides,
          tvaActive,
          tauxTva: parseNumber(tauxTva),
          remise: parseNumber(remise),
          payee,
          notes,
          garantie: {
            active: garantieActive,
            duree: Math.round(parseNumber(duree)),
            unite,
            limiteKm: limiteKm.trim() ? Math.round(parseNumber(limiteKm)) : null,
            conditions: conditions.trim(),
          },
        }),
      );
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
      <PageHeader title="Nouvelle facture" description={`Numéro : ${numero.trim() ? numero.trim().toUpperCase() : apercuNumero(db, date)}`} />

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
              <Field
                label="N° de facture"
                error={numeroPris ? "Ce numéro est déjà utilisé par une autre facture." : undefined}
                hint="Laissez vide pour le numéro automatique."
              >
                <Input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder={apercuNumero(db, date)} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Prestations et pièces"
              description={tvaActive ? "Prix hors taxes" : undefined}
              actions={
                <>
                  <Button size="sm" variant="outline" onClick={() => setLignes([...lignes, nouvelleLigne("service")])}>
                    <Wrench /> Service
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setLignes([...lignes, nouvelleLigne("piece")])} disabled={pieces.length === 0}>
                    <Package /> Pièce du stock
                  </Button>
                </>
              }
            />
            <CardBody className="flex flex-col gap-3">
              {lignes.length === 0 && <p className="text-sm text-slate-500">Ajoutez un service ou une pièce.</p>}
              {lignes.map((l) => {
                const alerte = alerteStock(l);
                return (
                  <div key={l.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-2 inline-flex w-16 shrink-0 justify-center rounded px-1.5 py-0.5 text-xs font-medium ${
                          l.type === "service" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {l.type === "service" ? "Service" : "Pièce"}
                      </span>
                      <div className="flex-1">
                        {l.type === "piece" ? (
                          <Select value={l.pieceId} onChange={(e) => choisirPiece(l.id, e.target.value)}>
                            <option value="">— Choisir une pièce —</option>
                            {groupes
                              ? groupes.map((g) => (
                                  <optgroup key={g.label} label={g.label}>
                                    {g.items.map((pc) => (
                                      <OptionPiece key={pc.id} piece={pc} />
                                    ))}
                                  </optgroup>
                                ))
                              : pieces.map((pc) => <OptionPiece key={pc.id} piece={pc} />)}
                          </Select>
                        ) : (
                          <Input
                            value={l.designation}
                            onChange={(e) => setLigne(l.id, { designation: e.target.value })}
                            placeholder="Vidange, main-d'œuvre, diagnostic…"
                          />
                        )}
                      </div>
                      <Input
                        className="w-20 text-right"
                        inputMode="decimal"
                        value={l.quantite}
                        onChange={(e) => setLigne(l.id, { quantite: e.target.value })}
                        title="Quantité"
                      />
                      <Input
                        className="w-32 text-right"
                        inputMode="decimal"
                        value={l.prixUnitaire}
                        onChange={(e) => setLigne(l.id, { prixUnitaire: e.target.value })}
                        placeholder="Prix unit."
                        title="Prix unitaire (DA)"
                      />
                      <div className="w-32 pt-2 text-right text-sm font-medium">
                        {montant(totalLigne({ quantite: parseNumber(l.quantite), prixUnitaire: parseNumber(l.prixUnitaire) }))}
                      </div>
                      <Button variant="ghost" size="icon" className="mt-0.5" onClick={() => setLignes(lignes.filter((x) => x.id !== l.id))} title="Retirer">
                        <Trash2 />
                      </Button>
                    </div>
                    {l.type === "piece" && l.pieceId && (
                      <div className="mt-2 ml-[4.5rem]">
                        <Input
                          value={l.designation}
                          onChange={(e) => setLigne(l.id, { designation: e.target.value })}
                          className="h-8 text-xs"
                          title="Libellé imprimé sur la facture"
                        />
                      </div>
                    )}
                    {(saisieInvalide(l.quantite) || saisieInvalide(l.prixUnitaire)) && (
                      <p className="mt-1.5 ml-[4.5rem] text-xs text-red-700">{NOMBRE_INVALIDE}</p>
                    )}
                    {alerte && <p className="mt-1.5 ml-[4.5rem] text-xs text-amber-700">{alerte}</p>}
                  </div>
                );
              })}
            </CardBody>
          </Card>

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
        </div>

        <div className="flex flex-col gap-6">
          <Card className="sticky top-6">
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
              <Switch checked={payee} onChange={setPayee} label={payee ? "Payée" : "Non payée"} />
              <Field label="Notes (imprimées sur la facture)">
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              <Button onClick={enregistrer} className="w-full">
                <Save /> Enregistrer la facture
              </Button>
              <p className="text-xs text-slate-500">
                Une facture enregistrée ne peut plus être modifiée. En cas d'erreur, annulez-la et refaites-en une.
              </p>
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

function OptionPiece({ piece: pc }: { piece: Piece }) {
  return (
    <option value={pc.id}>
      {pc.designation}
      {pc.marque ? ` ${pc.marque}` : ""}
      {pc.reference ? ` (${pc.reference})` : ""} — stock : {pc.quantite} — {montant(pc.prixVente)} DA
    </option>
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
