// Formulaires réutilisés : client, véhicule, pièce, entrée de stock.

import { useEffect, useState } from "react";
import { useStore } from "../lib/store";
import type { Client, Compatibilite, Piece, Vehicule } from "../lib/types";
import { lireNombre, NOMBRE_INVALIDE, normalize, nowIso, parseNumber, saisieInvalide, uid } from "../lib/utils";
import { mouvement } from "../lib/billing";
import { ajouterMarqueVehicule, ajouterModele, enregistrerValeursPiece, libelleCompat, trouverMarque } from "../lib/listes";
import { Combobox } from "./ui/combobox";
import { MarqueLogo } from "./MarqueLogo";
import { X } from "lucide-react";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";
import { Field, Input, Select, Textarea } from "./ui/input";
import { useToast } from "./ui/toast";

// ---------- Client ----------

export function ClientDialog({
  open,
  onClose,
  client,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  client?: Client | null;
  onSaved?: (c: Client) => void;
}) {
  const { db, update } = useStore();
  const toast = useToast();
  const [form, setForm] = useState({ nom: "", telephone: "", adresse: "", notes: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setForm({
        nom: client?.nom ?? "",
        telephone: client?.telephone ?? "",
        adresse: client?.adresse ?? "",
        notes: client?.notes ?? "",
      });
      setErrors({});
    }
  }, [open, client]);

  function submit() {
    const e: Record<string, string> = {};
    if (!form.nom.trim()) e.nom = "Le nom est obligatoire.";
    const tel = form.telephone.replace(/\s/g, "");
    if (tel && db.clients.some((c) => c.id !== client?.id && c.telephone.replace(/\s/g, "") === tel)) {
      e.telephone = "Un autre client a déjà ce numéro.";
    }
    setErrors(e);
    if (Object.keys(e).length) return;

    const saved = update((d) => {
      const data = {
        nom: form.nom.trim(),
        telephone: form.telephone.trim(),
        adresse: form.adresse.trim(),
        notes: form.notes.trim(),
      };
      if (client) {
        const c = d.clients.find((x) => x.id === client.id)!;
        Object.assign(c, data);
        return c;
      }
      const c: Client = { id: uid(), creeLe: nowIso(), ...data };
      d.clients.push(c);
      return c;
    });
    toast.success(client ? "Client modifié." : "Client ajouté.");
    onSaved?.(saved);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={client ? "Modifier le client" : "Nouveau client"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={submit}>Enregistrer</Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Nom complet" required error={errors.nom}>
          <Input autoFocus value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
        </Field>
        <Field label="Téléphone" error={errors.telephone}>
          <Input value={form.telephone} onChange={(e) => setForm({ ...form, telephone: e.target.value })} placeholder="05 55 12 34 56" />
        </Field>
        <Field label="Adresse">
          <Input value={form.adresse} onChange={(e) => setForm({ ...form, adresse: e.target.value })} />
        </Field>
        <Field label="Notes">
          <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}

// ---------- Véhicule ----------

export function VehiculeDialog({
  open,
  onClose,
  vehicule,
  clientId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  vehicule?: Vehicule | null;
  clientId?: string;
  onSaved?: (v: Vehicule) => void;
}) {
  const { db, update } = useStore();
  const toast = useToast();
  const empty = { clientId: "", immatriculation: "", marque: "", modele: "", annee: "", kilometrage: "", vin: "", couleur: "", notes: "" };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      vehicule
        ? {
            clientId: vehicule.clientId,
            immatriculation: vehicule.immatriculation,
            marque: vehicule.marque,
            modele: vehicule.modele,
            annee: vehicule.annee,
            kilometrage: vehicule.kilometrage?.toString() ?? "",
            vin: vehicule.vin,
            couleur: vehicule.couleur,
            notes: vehicule.notes,
          }
        : { ...empty, clientId: clientId ?? "" },
    );
  }, [open, vehicule, clientId]);

  const clients = [...db.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const marques = db.listes.marquesVehicules.map((m) => m.nom);
  const modeles = trouverMarque(db, form.marque)?.modeles ?? [];

  function submit() {
    const e: Record<string, string> = {};
    if (!form.clientId) e.clientId = "Choisissez le propriétaire.";
    const immat = form.immatriculation.trim().toUpperCase();
    if (!immat) e.immatriculation = "L'immatriculation est obligatoire.";
    else if (db.vehicules.some((v) => v.id !== vehicule?.id && normalize(v.immatriculation) === normalize(immat))) {
      e.immatriculation = "Ce véhicule existe déjà.";
    }
    if (!form.marque.trim()) e.marque = "La marque est obligatoire.";
    if (saisieInvalide(form.kilometrage)) e.kilometrage = NOMBRE_INVALIDE;
    setErrors(e);
    if (Object.keys(e).length) return;

    const saved = update((d) => {
      const data = {
        clientId: form.clientId,
        immatriculation: immat,
        marque: ajouterMarqueVehicule(d, form.marque),
        modele: form.marque.trim() && form.modele.trim() ? ajouterModele(d, form.marque, form.modele) : form.modele.trim(),
        annee: form.annee.trim(),
        kilometrage: form.kilometrage.trim() ? Math.round(parseNumber(form.kilometrage)) : null,
        vin: form.vin.trim().toUpperCase(),
        couleur: form.couleur.trim(),
        notes: form.notes.trim(),
      };
      if (vehicule) {
        const v = d.vehicules.find((x) => x.id === vehicule.id)!;
        Object.assign(v, data);
        return v;
      }
      const v: Vehicule = { id: uid(), creeLe: nowIso(), ...data };
      d.vehicules.push(v);
      return v;
    });
    toast.success(vehicule ? "Véhicule modifié." : "Véhicule ajouté.");
    onSaved?.(saved);
    onClose();
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      title={vehicule ? "Modifier le véhicule" : "Nouveau véhicule"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={submit}>Enregistrer</Button>
        </>
      }
    >
      <form
        className="grid grid-cols-2 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Propriétaire" required error={errors.clientId} className="col-span-2">
          <Select value={form.clientId} onChange={set("clientId")} disabled={!!clientId && !vehicule}>
            <option value="">— Choisir un client —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom} {c.telephone && `(${c.telephone})`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Immatriculation" required error={errors.immatriculation}>
          <Input autoFocus value={form.immatriculation} onChange={set("immatriculation")} placeholder="12345-121-16" />
        </Field>
        <Field label="Kilométrage" error={errors.kilometrage}>
          <Input inputMode="numeric" value={form.kilometrage} onChange={set("kilometrage")} />
        </Field>
        <Field label="Marque" required error={errors.marque}>
          <Combobox value={form.marque} onChange={(v) => setForm({ ...form, marque: v })} options={marques} placeholder="Renault" icon={(m) => <MarqueLogo marque={m} size="sm" />} />
        </Field>
        <Field label="Modèle">
          <Combobox value={form.modele} onChange={(v) => setForm({ ...form, modele: v })} options={modeles} placeholder="Clio 4" />
        </Field>
        <Field label="Année">
          <Input inputMode="numeric" value={form.annee} onChange={set("annee")} />
        </Field>
        <Field label="Couleur">
          <Input value={form.couleur} onChange={set("couleur")} />
        </Field>
        <Field label="N° de châssis (VIN)" className="col-span-2">
          <Input value={form.vin} onChange={set("vin")} />
        </Field>
        <Field label="Notes" className="col-span-2">
          <Textarea value={form.notes} onChange={set("notes")} />
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}

// ---------- Pièce ----------

export function PieceDialog({ open, onClose, piece }: { open: boolean; onClose: () => void; piece?: Piece | null }) {
  const { db, update } = useStore();
  const toast = useToast();
  const empty = { reference: "", designation: "", categorie: "", marque: "", prixAchat: "", prixVente: "", quantite: "0", seuilAlerte: "2" };
  const [form, setForm] = useState(empty);
  const [compat, setCompat] = useState<Compatibilite[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setCompat(piece ? piece.compatibilites.map((c) => ({ ...c })) : []);
    setForm(
      piece
        ? {
            reference: piece.reference,
            designation: piece.designation,
            categorie: piece.categorie,
            marque: piece.marque,
            prixAchat: String(piece.prixAchat),
            prixVente: String(piece.prixVente),
            quantite: String(piece.quantite),
            seuilAlerte: String(piece.seuilAlerte),
          }
        : empty,
    );
  }, [open, piece]);

  function submit() {
    const e: Record<string, string> = {};
    if (!form.designation.trim()) e.designation = "La désignation est obligatoire.";
    const ref = form.reference.trim();
    if (ref && db.pieces.some((p) => p.id !== piece?.id && normalize(p.reference) === normalize(ref))) {
      e.reference = "Cette référence existe déjà.";
    }
    if (saisieInvalide(form.prixAchat)) e.prixAchat = NOMBRE_INVALIDE;
    if (!form.prixVente.trim()) e.prixVente = "Le prix de vente est obligatoire.";
    else if (saisieInvalide(form.prixVente)) e.prixVente = NOMBRE_INVALIDE;
    // La quantité peut être négative (pièce vendue avant d'être entrée en stock).
    if (form.quantite.trim() && lireNombre(form.quantite) === null) e.quantite = NOMBRE_INVALIDE;
    if (saisieInvalide(form.seuilAlerte)) e.seuilAlerte = NOMBRE_INVALIDE;
    setErrors(e);
    if (Object.keys(e).length) return;

    update((d) => {
      const data = {
        reference: ref,
        designation: form.designation.trim(),
        categorie: form.categorie,
        marque: form.marque,
        compatibilites: compat,
        prixAchat: parseNumber(form.prixAchat),
        prixVente: parseNumber(form.prixVente),
        seuilAlerte: Math.max(0, parseNumber(form.seuilAlerte)),
      };
      // Catégorie, marque et véhicules : orthographe de la liste, et ajout s'ils sont nouveaux.
      enregistrerValeursPiece(d, data);
      const qte = parseNumber(form.quantite);
      if (piece) {
        const p = d.pieces.find((x) => x.id === piece.id)!;
        Object.assign(p, data);
        if (qte !== p.quantite) mouvement(d, p, qte - p.quantite, "ajustement", "Correction manuelle");
      } else {
        const p: Piece = { id: uid(), creeLe: nowIso(), quantite: 0, ...data };
        d.pieces.push(p);
        if (qte !== 0) mouvement(d, p, qte, "entree", "Stock initial");
      }
    });
    toast.success(piece ? "Pièce modifiée." : "Pièce ajoutée.");
    onClose();
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      title={piece ? "Modifier la pièce" : "Nouvelle pièce"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={submit}>Enregistrer</Button>
        </>
      }
    >
      <form
        className="grid grid-cols-2 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Désignation" required error={errors.designation} className="col-span-2">
          <Input autoFocus value={form.designation} onChange={set("designation")} placeholder="Filtre à huile" />
        </Field>
        <Field label="Référence" error={errors.reference}>
          <Input value={form.reference} onChange={set("reference")} />
        </Field>
        <Field label="Marque de la pièce" hint="Facultatif">
          <Combobox value={form.marque} onChange={(v) => setForm({ ...form, marque: v })} options={db.listes.marquesPieces} placeholder="Bosch, Valeo…" />
        </Field>
        <Field label="Catégorie" className="col-span-2">
          <Combobox value={form.categorie} onChange={(v) => setForm({ ...form, categorie: v })} options={db.listes.categories} placeholder="Filtres, Freinage…" />
        </Field>
        <Field label="Prix d'achat (DA)" error={errors.prixAchat}>
          <Input inputMode="decimal" value={form.prixAchat} onChange={set("prixAchat")} />
        </Field>
        <Field label="Prix de vente (DA)" required error={errors.prixVente}>
          <Input inputMode="decimal" value={form.prixVente} onChange={set("prixVente")} />
        </Field>
        <Field label="Quantité en stock" error={errors.quantite} hint={piece ? "Une correction est enregistrée dans l'historique." : undefined}>
          <Input inputMode="decimal" value={form.quantite} onChange={set("quantite")} />
        </Field>
        <Field label="Seuil d'alerte" error={errors.seuilAlerte} hint="Alerte quand la quantité descend à ce niveau.">
          <Input inputMode="decimal" value={form.seuilAlerte} onChange={set("seuilAlerte")} />
        </Field>
        <div className="col-span-2">
          <CompatibilitesEditor value={compat} onChange={setCompat} />
        </div>
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}

/** Liste des véhicules sur lesquels la pièce se monte. Vide = pièce universelle. */
function CompatibilitesEditor({ value, onChange }: { value: Compatibilite[]; onChange: (v: Compatibilite[]) => void }) {
  const { db } = useStore();
  const [marque, setMarque] = useState("");
  const [modele, setModele] = useState("");
  const [err, setErr] = useState("");
  const TOUS = "Tous les modèles";
  const modeles = trouverMarque(db, marque)?.modeles ?? [];

  function ajouter() {
    setErr("");
    if (!marque.trim()) return setErr("Choisissez une marque.");
    const tous = !modele.trim() || normalize(modele) === normalize(TOUS);
    const c: Compatibilite = { marque: marque.trim(), modele: tous ? null : modele.trim() };
    const deja = value.some((x) => normalize(x.marque) === normalize(c.marque) && normalize(x.modele ?? "*") === normalize(c.modele ?? "*"));
    if (!deja) onChange([...value, c]);
    setModele("");
  }

  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="text-sm font-medium text-slate-700">Véhicules compatibles</p>
      <p className="mb-3 text-xs text-slate-500">Laissez vide pour une pièce universelle (huile, ampoule…).</p>
      {value.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {value.map((c, i) => (
            <span key={i} className="inline-flex items-center gap-1 rounded-md bg-blue-50 py-0.5 pr-1 pl-2 text-xs font-medium text-blue-800">
              {libelleCompat(c)}
              <button
                type="button"
                className="cursor-pointer rounded p-0.5 hover:bg-blue-100"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
                aria-label="Retirer"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex items-start gap-2">
        <Combobox
          className="flex-1"
          value={marque}
          onChange={(v) => {
            setMarque(v);
            setModele("");
          }}
          options={db.listes.marquesVehicules.map((m) => m.nom)}
          placeholder="Marque"
          icon={(m) => <MarqueLogo marque={m} size="sm" />}
        />
        <Combobox className="flex-1" value={modele} onChange={setModele} options={[TOUS, ...modeles]} placeholder={TOUS} disabled={!marque.trim()} />
        <Button variant="outline" onClick={ajouter}>
          Ajouter
        </Button>
      </div>
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
}

// ---------- Entrée de stock ----------

export function EntreeStockDialog({ open, onClose, piece }: { open: boolean; onClose: () => void; piece: Piece | null }) {
  const { update } = useStore();
  const toast = useToast();
  const [qte, setQte] = useState("");
  const [prix, setPrix] = useState("");
  const [motif, setMotif] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (open && piece) {
      setQte("");
      setPrix(String(piece.prixAchat));
      setMotif("Achat fournisseur");
      setErr("");
    }
  }, [open, piece]);

  if (!piece) return null;

  function submit() {
    if (saisieInvalide(qte)) return setErr(NOMBRE_INVALIDE);
    if (saisieInvalide(prix)) return setErr(`Prix d'achat. ${NOMBRE_INVALIDE}`);
    const n = parseNumber(qte);
    if (n <= 0) {
      setErr("Saisissez une quantité supérieure à 0.");
      return;
    }
    update((d) => {
      const p = d.pieces.find((x) => x.id === piece!.id)!;
      if (prix.trim()) p.prixAchat = parseNumber(prix);
      mouvement(d, p, n, "entree", motif.trim() || "Entrée de stock");
    });
    toast.success(`${n} × ${piece!.designation} ajouté(s) au stock.`);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Entrée de stock"
      description={`${piece.designation} — en stock : ${piece.quantite}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={submit}>Ajouter au stock</Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Quantité reçue" required error={err}>
          <Input autoFocus inputMode="decimal" value={qte} onChange={(e) => setQte(e.target.value)} />
        </Field>
        <Field label="Prix d'achat unitaire (DA)" hint="Met à jour le prix d'achat de la pièce.">
          <Input inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} />
        </Field>
        <Field label="Motif">
          <Input value={motif} onChange={(e) => setMotif(e.target.value)} />
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}
