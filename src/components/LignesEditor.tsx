// Saisie des lignes (services et pièces), commune aux factures, devis et interventions.

import { useMemo } from "react";
import { Package, Trash2, Wrench } from "lucide-react";
import { useStore } from "../lib/store";
import { totalLigne } from "../lib/billing";
import { compatibilite, memeNom } from "../lib/listes";
import { montant } from "../lib/format";
import type { LigneFacture, Piece, TypeLigne, Vehicule } from "../lib/types";
import { lireNombre, NOMBRE_INVALIDE, parseNumber, saisieInvalide, uid } from "../lib/utils";
import { Button } from "./ui/button";
import { Input, Select } from "./ui/input";
import { Combobox } from "./ui/combobox";

/** Ligne en cours de saisie (champs texte pour une saisie libre). */
export interface LigneSaisie {
  id: string;
  type: TypeLigne;
  pieceId: string;
  reference: string;
  designation: string;
  quantite: string;
  prixUnitaire: string;
}

export function nouvelleLigne(type: TypeLigne): LigneSaisie {
  return { id: uid(), type, pieceId: "", reference: "", designation: "", quantite: "1", prixUnitaire: "" };
}

export function versSaisie(l: LigneFacture): LigneSaisie {
  return {
    id: uid(),
    type: l.type,
    pieceId: l.pieceId ?? "",
    reference: l.reference ?? "",
    designation: l.designation,
    quantite: String(l.quantite),
    prixUnitaire: String(l.prixUnitaire),
  };
}

export function versLignes(lignes: LigneSaisie[]): LigneFacture[] {
  return lignes.map((l) => ({
    id: l.id,
    type: l.type,
    pieceId: l.pieceId || undefined,
    reference: l.reference || undefined,
    designation: l.designation,
    quantite: parseNumber(l.quantite),
    prixUnitaire: parseNumber(l.prixUnitaire),
  }));
}

/** Seules les lignes de service entièrement vides sont ignorées. */
const vide = (l: LigneSaisie) => l.type === "service" && !l.designation.trim() && !l.prixUnitaire.trim();

/** Vérifie les lignes ; renvoie un message d'erreur, ou les lignes valides. */
export function validerLignes(lignes: LigneSaisie[], db: { pieces: Piece[] }): { erreur: string } | { lignes: LigneFacture[] } {
  if (lignes.every(vide)) return { erreur: "Ajoutez au moins une ligne avec une désignation et un prix." };
  for (const [i, l] of lignes.entries()) {
    if (vide(l)) continue;
    const n = `Ligne ${i + 1} : `;
    if (l.type === "piece" && !l.pieceId) return { erreur: `${n}choisissez la pièce dans le stock.` };
    if (l.type === "piece" && !db.pieces.some((p) => p.id === l.pieceId)) return { erreur: `${n}cette pièce n'existe plus dans le stock.` };
    if (!l.designation.trim()) return { erreur: `${n}la désignation est vide.` };
    if (saisieInvalide(l.quantite)) return { erreur: `${n}quantité. ${NOMBRE_INVALIDE}` };
    if (parseNumber(l.quantite) <= 0) return { erreur: `${n}la quantité doit être supérieure à 0.` };
    if (!l.prixUnitaire.trim()) return { erreur: `${n}indiquez le prix (0 si c'est gratuit).` };
    if ((lireNombre(l.prixUnitaire) ?? 0) < 0) return { erreur: `${n}le prix ne peut pas être négatif. Utilisez la remise.` };
    if (saisieInvalide(l.prixUnitaire)) return { erreur: `${n}prix. ${NOMBRE_INVALIDE}` };
  }
  return { lignes: versLignes(lignes.filter((l) => !vide(l))) };
}

export function BoutonsAjout({ onAdd }: { onAdd: (type: TypeLigne) => void }) {
  const { db } = useStore();
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => onAdd("service")}>
        <Wrench /> Service
      </Button>
      <Button size="sm" variant="outline" onClick={() => onAdd("piece")} disabled={db.pieces.length === 0}>
        <Package /> Pièce du stock
      </Button>
    </>
  );
}

export function LignesEditor({
  lignes,
  onChange,
  vehicule,
  alerteStock = true,
}: {
  lignes: LigneSaisie[];
  onChange: (l: LigneSaisie[]) => void;
  vehicule?: Vehicule;
  alerteStock?: boolean;
}) {
  const { db } = useStore();
  const pieces = useMemo(() => [...db.pieces].sort((a, b) => a.designation.localeCompare(b.designation, "fr")), [db.pieces]);
  const prestations = useMemo(() => db.prestations.map((p) => p.designation), [db.prestations]);

  // Avec un véhicule choisi : d'abord les pièces prévues pour lui, puis les universelles, puis les autres.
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

  function setLigne(id: string, patch: Partial<LigneSaisie>) {
    onChange(lignes.map((l) => (l.id === id ? { ...l, ...patch } : l)));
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

  /** Un service choisi dans le catalogue prend son prix habituel. */
  function changerService(l: LigneSaisie, designation: string) {
    const presta = db.prestations.find((p) => memeNom(p.designation, designation));
    setLigne(l.id, {
      designation,
      ...(presta && presta.prix > 0 && (!l.prixUnitaire.trim() || l.prixUnitaire === "0") ? { prixUnitaire: String(presta.prix) } : {}),
    });
  }

  function alerte(l: LigneSaisie): string | null {
    if (!alerteStock || l.type !== "piece" || !l.pieceId) return null;
    const piece = db.pieces.find((x) => x.id === l.pieceId);
    if (!piece) return "Cette pièce n'existe plus dans le stock.";
    const demande = lignes.filter((x) => x.pieceId === l.pieceId).reduce((s, x) => s + parseNumber(x.quantite), 0);
    return demande > piece.quantite ? `Stock insuffisant : ${piece.quantite} disponible(s)` : null;
  }

  return (
    <div className="flex flex-col gap-3">
      {lignes.length === 0 && <p className="text-sm text-slate-500">Ajoutez un service ou une pièce.</p>}
      {lignes.map((l) => {
        const a = alerte(l);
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
                  <Combobox
                    value={l.designation}
                    onChange={(v) => changerService(l, v)}
                    options={prestations}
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
              <Button variant="ghost" size="icon" className="mt-0.5" onClick={() => onChange(lignes.filter((x) => x.id !== l.id))} title="Retirer">
                <Trash2 />
              </Button>
            </div>
            {l.type === "piece" && l.pieceId && (
              <div className="mt-2 ml-[4.5rem]">
                <Input
                  value={l.designation}
                  onChange={(e) => setLigne(l.id, { designation: e.target.value })}
                  className="h-8 text-xs"
                  title="Libellé imprimé sur le document"
                />
              </div>
            )}
            {(saisieInvalide(l.quantite) || saisieInvalide(l.prixUnitaire)) && (
              <p className="mt-1.5 ml-[4.5rem] text-xs text-red-700">{NOMBRE_INVALIDE}</p>
            )}
            {a && <p className="mt-1.5 ml-[4.5rem] text-xs text-amber-700">{a}</p>}
          </div>
        );
      })}
    </div>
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
