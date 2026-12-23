// Recherche partout depuis n'importe quel écran : plaque, téléphone, nom, n° de facture, pièce…
// Raccourci : Ctrl+K.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Car, FileSignature, FileText, Package, Search, Truck, User, Wrench } from "lucide-react";
import { useStore } from "../lib/store";
import { matches } from "../lib/utils";
import { dateFr } from "../lib/format";
import { cn } from "../lib/utils";

interface Resultat {
  groupe: string;
  icon: ReactNode;
  titre: string;
  detail: string;
  lien: string;
}

const MAX_PAR_GROUPE = 5;

export function RechercheGlobale() {
  const { db } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [actif, setActif] = useState(0);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const resultats = useMemo<Resultat[]>(() => {
    if (q.trim().length < 2) return [];
    const r: Resultat[] = [];
    const ajouter = <T,>(groupe: string, icon: ReactNode, items: T[], filtre: (x: T) => boolean, map: (x: T) => Omit<Resultat, "groupe" | "icon">) => {
      for (const x of items.filter(filtre).slice(0, MAX_PAR_GROUPE)) r.push({ groupe, icon, ...map(x) });
    };
    ajouter("Clients", <User />, db.clients, (c) => matches(q, c.nom, c.telephone), (c) => ({ titre: c.nom, detail: c.telephone, lien: `/clients/${c.id}` }));
    ajouter(
      "Véhicules",
      <Car />,
      db.vehicules,
      (v) => matches(q, v.immatriculation, v.vin, `${v.marque} ${v.modele}`),
      (v) => ({
        titre: v.immatriculation,
        detail: `${v.marque} ${v.modele} — ${db.clients.find((c) => c.id === v.clientId)?.nom ?? v.ancienProprietaire ?? ""}`,
        lien: `/vehicules/${v.id}`,
      }),
    );
    ajouter(
      "Atelier",
      <Wrench />,
      [...db.interventions].reverse(),
      (i) => matches(q, i.numero, i.client.nom, i.client.telephone, i.vehicule?.immatriculation, i.vehicule ? `${i.vehicule.marque} ${i.vehicule.modele}` : "", i.demande),
      (i) => ({ titre: `${i.numero} — ${i.vehicule?.immatriculation ?? ""}`, detail: `${i.client.nom} · entré le ${dateFr(i.dateEntree)}`, lien: `/atelier/${i.id}` }),
    );
    ajouter(
      "Factures",
      <FileText />,
      [...db.factures].reverse(),
      (f) => matches(q, f.numero, f.client.nom, f.client.telephone, f.vehicule?.immatriculation, f.vehicule ? `${f.vehicule.marque} ${f.vehicule.modele}` : ""),
      (f) => ({ titre: f.numero, detail: `${f.client.nom} · ${dateFr(f.date)}`, lien: `/factures/${f.id}` }),
    );
    ajouter(
      "Devis",
      <FileSignature />,
      [...db.devis].reverse(),
      (d) => matches(q, d.numero, d.client.nom, d.client.telephone, d.vehicule?.immatriculation, d.vehicule ? `${d.vehicule.marque} ${d.vehicule.modele}` : ""),
      (d) => ({ titre: d.numero, detail: `${d.client.nom} · ${dateFr(d.date)}`, lien: `/devis/${d.id}` }),
    );
    ajouter(
      "Pièces",
      <Package />,
      db.pieces,
      (p) => matches(q, p.designation, p.reference, p.marque),
      (p) => ({ titre: p.designation, detail: `${p.reference ? `Réf. ${p.reference} · ` : ""}stock : ${p.quantite}`, lien: `/stock?q=${encodeURIComponent(p.designation)}` }),
    );
    ajouter("Fournisseurs", <Truck />, db.fournisseurs, (f) => matches(q, f.nom, f.telephone), (f) => ({ titre: f.nom, detail: f.telephone, lien: "/achats" }));
    return r;
  }, [q, db]);

  useEffect(() => setActif(0), [q]);

  function aller(r: Resultat) {
    navigate(r.lien);
    setOpen(false);
    setQ("");
    ref.current?.blur();
  }

  return (
    <div className="relative w-full max-w-xl">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
      <input
        ref={ref}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActif((a) => Math.min(a + 1, resultats.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActif((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && resultats[actif]) {
            aller(resultats[actif]);
          } else if (e.key === "Escape") {
            setOpen(false);
            ref.current?.blur();
          }
        }}
        placeholder="Rechercher partout : plaque, téléphone, nom, n° de facture, pièce…   (Ctrl+K)"
        className="h-10 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm shadow-sm placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute top-full right-0 left-0 z-40 mt-1 max-h-[70vh] overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl" onMouseDown={(e) => e.preventDefault()}>
          {resultats.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">Aucun résultat pour « {q.trim()} ».</p>}
          {resultats.map((r, i) => (
            <div key={`${r.lien}-${i}`}>
              {(i === 0 || resultats[i - 1].groupe !== r.groupe) && (
                <p className="px-4 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{r.groupe}</p>
              )}
              <button
                onClick={() => aller(r)}
                onMouseEnter={() => setActif(i)}
                className={cn("flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-sm [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-slate-400", i === actif && "bg-blue-50")}
              >
                {r.icon}
                <span className="font-medium text-slate-900">{r.titre}</span>
                <span className="truncate text-slate-500">{r.detail}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
