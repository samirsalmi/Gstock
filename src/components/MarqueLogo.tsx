// Logo d'une marque de véhicule, affiché à côté du nom pour la reconnaître d'un coup d'œil.
//
// Les logos viennent du paquet « simple-icons » (licence CC0), inclus dans l'application :
// ils fonctionnent hors ligne. Ce sont des marques déposées de leurs propriétaires ; ils servent
// uniquement à indiquer la marque d'un véhicule, jamais sur l'identité de l'application, les
// factures ou les garanties. Une marque sans logo affiche ses initiales.

import {
  siAudi,
  siBmw,
  siChevrolet,
  siCitroen,
  siDacia,
  siFiat,
  siFord,
  siHyundai,
  siKia,
  siMazda,
  siMitsubishi,
  siNissan,
  siOpel,
  siPeugeot,
  siRenault,
  siSeat,
  siSkoda,
  siSuzuki,
  siToyota,
  siVolkswagen,
  type SimpleIcon,
} from "simple-icons";
import { cn, normalize } from "../lib/utils";

const LOGOS: Record<string, SimpleIcon> = {
  audi: siAudi,
  bmw: siBmw,
  chevrolet: siChevrolet,
  citroen: siCitroen,
  dacia: siDacia,
  fiat: siFiat,
  ford: siFord,
  hyundai: siHyundai,
  kia: siKia,
  mazda: siMazda,
  mitsubishi: siMitsubishi,
  nissan: siNissan,
  opel: siOpel,
  peugeot: siPeugeot,
  renault: siRenault,
  seat: siSeat,
  skoda: siSkoda,
  suzuki: siSuzuki,
  toyota: siToyota,
  volkswagen: siVolkswagen,
  vw: siVolkswagen,
};

/** Couleur de la marque, sauf si elle est trop claire pour un fond blanc. */
function couleur(hex: string): string {
  const n = parseInt(hex, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.75 ? "#334155" : `#${hex}`;
}

function initiales(nom: string): string {
  const mots = nom.trim().split(/[\s-]+/).filter(Boolean);
  if (mots.length >= 2) return (mots[0][0] + mots[1][0]).toUpperCase();
  return nom.trim().slice(0, 2).toUpperCase();
}

export function MarqueLogo({ marque, size = "md", className }: { marque: string; size?: "sm" | "md" | "lg"; className?: string }) {
  if (!marque.trim()) return null;
  const icon = LOGOS[normalize(marque).replace(/[^a-z0-9]/g, "")];
  const box = size === "sm" ? "size-5" : size === "lg" ? "size-10" : "size-7";
  const svg = size === "sm" ? "size-3.5" : size === "lg" ? "size-6" : "size-4.5";
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white", box, className)}
      title={marque}
      aria-hidden
    >
      {icon ? (
        <svg viewBox="0 0 24 24" className={svg} fill={couleur(icon.hex)}>
          <path d={icon.path} />
        </svg>
      ) : (
        <span className={cn("font-semibold text-slate-500", size === "sm" ? "text-[9px]" : size === "lg" ? "text-sm" : "text-[10px]")}>
          {initiales(marque)}
        </span>
      )}
    </span>
  );
}
