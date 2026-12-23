// Génération des PDF : facture et certificat de garantie (A4, en français).

import { GState, jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import type { Devis, Facture, Parametres } from "./types";
import { montantPaye, resteAPayer } from "./billing";
import { ajouterDuree, dateFr, dinars, dinarsEnLettres, entier, montant } from "./format";
import { backend } from "./backend";

const M = 15; // marge (mm)
const W = 210;
const BLEU: [number, number, number] = [29, 78, 216];
const GRIS: [number, number, number] = [100, 116, 139];
const NOIR: [number, number, number] = [15, 23, 42];

type Doc = jsPDF & { lastAutoTable?: { finalY: number } };

/** En-tête commun : nom du garage (intégré au logiciel) + coordonnées. Renvoie la position y suivante. */
function entete(doc: Doc, shopName: string, p: Parametres, titre: string, numero: string, date: string): number {
  doc.setTextColor(...NOIR);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  const nomLignes = doc.splitTextToSize(shopName, 110) as string[];
  doc.text(nomLignes, M, 20);
  let y = 20 + nomLignes.length * 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...GRIS);
  const infos = [
    p.adresse,
    [p.telephone && `Tél : ${p.telephone}`, p.email].filter(Boolean).join("   "),
    [p.rc && `RC : ${p.rc}`, p.nif && `NIF : ${p.nif}`].filter(Boolean).join("   "),
    [p.nis && `NIS : ${p.nis}`, p.art && `AI : ${p.art}`].filter(Boolean).join("   "),
  ].filter(Boolean);
  for (const l of infos) {
    doc.text(l, M, y);
    y += 4.5;
  }

  // Bloc titre à droite
  doc.setTextColor(...BLEU);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(titre, W - M, 20, { align: "right" });
  doc.setTextColor(...NOIR);
  doc.setFontSize(10);
  doc.text(`N° ${numero}`, W - M, 28, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.text(`Date : ${dateFr(date)}`, W - M, 33.5, { align: "right" });

  y = Math.max(y, 38) + 3;
  doc.setDrawColor(...BLEU);
  doc.setLineWidth(0.6);
  doc.line(M, y, W - M, y);
  return y + 7;
}

/** Deux encadrés côte à côte : client et véhicule. */
function blocsClientVehicule(doc: Doc, f: Pick<Facture, "client" | "vehicule" | "kilometrage">, y: number): number {
  const larg = (W - 2 * M - 6) / 2;
  const h = 26;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(M, y, larg, h, 2, 2);
  doc.roundedRect(M + larg + 6, y, larg, h, 2, 2);

  const titre = (t: string, x: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...GRIS);
    doc.text(t, x + 4, y + 6);
  };
  const ligne = (t: string, x: number, dy: number, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(10);
    doc.setTextColor(...NOIR);
    doc.text(t, x + 4, y + dy, { maxWidth: larg - 8 });
  };

  titre("CLIENT", M);
  ligne(f.client.nom, M, 12, true);
  if (f.client.telephone) ligne(`Tél : ${f.client.telephone}`, M, 17.5);
  if (f.client.adresse) ligne(f.client.adresse, M, 23);

  const x2 = M + larg + 6;
  titre("VÉHICULE", x2);
  if (f.vehicule) {
    ligne(`${f.vehicule.marque} ${f.vehicule.modele} ${f.vehicule.annee ? `(${f.vehicule.annee})` : ""}`.trim(), x2, 12, true);
    ligne(`Immatriculation : ${f.vehicule.immatriculation}`, x2, 17.5);
    if (f.kilometrage !== null) ligne(`Kilométrage : ${entier(f.kilometrage)} km`, x2, 23);
  } else {
    ligne("—", x2, 12);
  }
  return y + h + 8;
}

function piedDePage(doc: Doc, shopName: string, texte: string) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...GRIS);
    doc.setDrawColor(226, 232, 240);
    doc.line(M, 284, W - M, 284);
    doc.text(texte ? `${shopName} — ${texte}` : shopName, M, 289);
    doc.text(`Page ${i} / ${n}`, W - M, 289, { align: "right" });
  }
}

/** « FACTURE ANNULÉE » en diagonale sur chaque page (décret exécutif n° 05-468, art. 10). */
function mentionAnnulee(doc: Doc) {
  const texte = "FACTURE ANNULÉE";
  const angle = 40;
  const rad = (angle * Math.PI) / 180;
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i);
    doc.saveGraphicsState();
    doc.setGState(new GState({ opacity: 0.35 })); // le contenu reste lisible dessous
    doc.setTextColor(220, 38, 38);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(58);
    // Départ calculé à la main : l'alignement centré de jsPDF ne tient pas compte de l'angle.
    const demi = doc.getTextWidth(texte) / 2;
    doc.text(texte, W / 2 - demi * Math.cos(rad), 150 + demi * Math.sin(rad), { angle });
    doc.restoreGraphicsState();
  }
}

/** Passe à une nouvelle page si la hauteur demandée ne tient pas. */
function place(doc: Doc, y: number, hauteur: number): number {
  if (y + hauteur > 278) {
    doc.addPage();
    return 20;
  }
  return y;
}

export function facturePdf(f: Facture, shopName: string, p: Parametres): jsPDF {
  return documentPdf("facture", f, shopName, p);
}

export function devisPdf(dv: Devis, shopName: string, p: Parametres): jsPDF {
  return documentPdf("devis", dv, shopName, p);
}

/** Facture ou devis : même mise en page, mentions différentes. */
function documentPdf(kind: "facture" | "devis", f: Facture | Devis, shopName: string, p: Parametres): jsPDF {
  const fac = kind === "facture" ? (f as Facture) : null;
  const dv = kind === "devis" ? (f as Devis) : null;
  const doc: Doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = entete(doc, shopName, p, kind === "facture" ? "FACTURE" : "DEVIS", f.numero, f.date);
  y = blocsClientVehicule(doc, f, y);

  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Désignation", "Type", "Qté", "P.U. (DA)", "Montant (DA)"]],
    body: f.lignes.map((l) => [
      l.reference ? `${l.designation}\nRéf. ${l.reference}` : l.designation,
      l.type === "service" ? "Service" : "Pièce",
      String(l.quantite),
      montant(l.prixUnitaire),
      montant(l.quantite * l.prixUnitaire),
    ]),
    styles: { font: "helvetica", fontSize: 9.5, cellPadding: 2.5, textColor: NOIR, lineColor: [226, 232, 240], lineWidth: 0.2 },
    headStyles: { fillColor: BLEU, textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { cellWidth: 20 },
      2: { cellWidth: 14, halign: "right" },
      3: { cellWidth: 30, halign: "right" },
      4: { cellWidth: 32, halign: "right" },
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 6;

  // Totaux
  const t = f.totaux;
  const lignesTotaux: [string, string][] = [];
  if (t.remise > 0 || f.tvaActive) lignesTotaux.push(["Sous-total", dinars(t.sousTotal)]);
  if (t.remise > 0) lignesTotaux.push(["Remise", `- ${dinars(t.remise)}`]);
  if (f.tvaActive) {
    lignesTotaux.push(["Total HT", dinars(t.totalHT)]);
    lignesTotaux.push([`TVA ${montant(f.tauxTva)} %`, dinars(t.montantTva)]);
  }
  y = place(doc, y, lignesTotaux.length * 6 + 30);
  const xL = W - M - 80;
  doc.setFontSize(10);
  for (const [label, val] of lignesTotaux) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...GRIS);
    doc.text(label, xL, y);
    doc.setTextColor(...NOIR);
    doc.text(val, W - M, y, { align: "right" });
    y += 6;
  }
  doc.setFillColor(239, 246, 255);
  doc.rect(xL - 3, y - 4.5, 83, 9, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...BLEU);
  doc.text(f.tvaActive ? "TOTAL TTC" : fac ? "TOTAL À PAYER" : "TOTAL", xL, y + 1.5);
  doc.text(dinars(t.totalTTC), W - M, y + 1.5, { align: "right" });
  y += 12;

  // Montant en lettres
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...NOIR);
  const lettres = doc.splitTextToSize(
    `${fac ? "Arrêtée la présente facture" : "Arrêté le présent devis"} à la somme de : ${dinarsEnLettres(t.totalTTC)}.`,
    W - 2 * M,
  ) as string[];
  y = place(doc, y, lettres.length * 5 + 40);
  doc.text(lettres, M, y);
  y += lettres.length * 5 + 3;

  doc.setFont("helvetica", "bold");
  if (fac) {
    const paye = montantPaye(fac);
    const couleur: [number, number, number] = fac.annulee ? [220, 38, 38] : fac.payee ? [4, 120, 87] : [180, 83, 9];
    doc.setTextColor(...couleur);
    const statut = fac.annulee
      ? "FACTURE ANNULÉE"
      : fac.payee
        ? "Payée"
        : paye > 0
          ? `Acompte reçu : ${dinars(paye)}   —   Reste à payer : ${dinars(resteAPayer(fac))}`
          : "Non payée";
    doc.text(statut, M, y);
  } else if (dv) {
    doc.setTextColor(...NOIR);
    doc.text(`Devis valable ${dv.validiteJours} jours, jusqu'au ${dateFr(ajouterDuree(dv.date, dv.validiteJours, "jours"))}.`, M, y);
  }
  y += 6;

  if (f.notes) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...GRIS);
    const n = doc.splitTextToSize(`Notes : ${f.notes}`, W - 2 * M) as string[];
    y = place(doc, y, n.length * 4.5 + 30);
    doc.text(n, M, y);
    y += n.length * 4.5 + 3;
  }
  if (fac?.garantie.active) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...GRIS);
    doc.text(`Garantie : voir certificat ${fac.numeroGarantie}.`, M, y);
    y += 6;
  }

  // Cachet et signature (et accord du client sur un devis)
  y = place(doc, y + 2, 32);
  doc.setDrawColor(203, 213, 225);
  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  if (dv) {
    doc.roundedRect(M, y, 70, 28, 2, 2);
    doc.text("Bon pour accord, signature du client", M + 4, y + 5);
  }
  doc.roundedRect(W - M - 70, y, 70, 28, 2, 2);
  doc.text("Cachet et signature", W - M - 66, y + 5);

  if (fac?.annulee) {
    mentionAnnulee(doc);
  }

  piedDePage(doc, shopName, p.piedFacture);
  return doc;
}

export function garantiePdf(f: Facture, shopName: string, p: Parametres): jsPDF {
  const doc: Doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = entete(doc, shopName, p, "GARANTIE", f.numeroGarantie, f.date);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...NOIR);
  doc.text("Certificat de garantie", W / 2, y, { align: "center" });
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...GRIS);
  doc.text(`Se rapportant à la facture ${f.numero} du ${dateFr(f.date)}`, W / 2, y, { align: "center" });
  y += 8;

  y = blocsClientVehicule(doc, f, y);

  // Période de garantie
  const g = f.garantie;
  const fin = ajouterDuree(f.date, g.duree, g.unite);
  const duree = `${g.duree} ${g.unite === "mois" ? "mois" : g.duree > 1 ? "jours" : "jour"}`;
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    theme: "grid",
    body: [
      ["Durée de la garantie", duree],
      ["Date de début", dateFr(f.date)],
      ["Date de fin", dateFr(fin)],
      ...(g.limiteKm
        ? [[
            "Limite kilométrique",
            f.kilometrage !== null
              ? `${entier(g.limiteKm)} km (jusqu'à ${entier(f.kilometrage + g.limiteKm)} km au compteur)`
              : `${entier(g.limiteKm)} km`,
          ]]
        : []),
    ],
    styles: { font: "helvetica", fontSize: 10, cellPadding: 3, textColor: NOIR, lineColor: [226, 232, 240], lineWidth: 0.2 },
    columnStyles: { 0: { cellWidth: 60, fontStyle: "bold", fillColor: [248, 250, 252] } },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 8;
  if (g.limiteKm) {
    doc.setFontSize(9);
    doc.setTextColor(...GRIS);
    doc.text("La garantie prend fin à la première des deux limites atteinte (date ou kilométrage).", M, y - 3);
    y += 3;
  }

  // Travaux et pièces couverts
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...NOIR);
  doc.text("Travaux et pièces couverts", M, y);
  autoTable(doc, {
    startY: y + 3,
    margin: { left: M, right: M },
    head: [["Désignation", "Type", "Qté"]],
    body: f.lignes.map((l) => [
      l.reference ? `${l.designation} (réf. ${l.reference})` : l.designation,
      l.type === "service" ? "Service" : "Pièce",
      String(l.quantite),
    ]),
    styles: { font: "helvetica", fontSize: 9.5, cellPadding: 2.5, textColor: NOIR, lineColor: [226, 232, 240], lineWidth: 0.2 },
    headStyles: { fillColor: BLEU, textColor: 255 },
    columnStyles: { 1: { cellWidth: 24 }, 2: { cellWidth: 16, halign: "right" } },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 8;

  // Conditions
  if (g.conditions) {
    const c = doc.splitTextToSize(g.conditions, W - 2 * M) as string[];
    y = place(doc, y, c.length * 4.6 + 12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Conditions de garantie", M, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(c, M, y);
    y += c.length * 4.6 + 6;
  }

  // Signatures
  y = place(doc, y, 34);
  doc.setDrawColor(203, 213, 225);
  const larg = (W - 2 * M - 10) / 2;
  doc.roundedRect(M, y, larg, 28, 2, 2);
  doc.roundedRect(M + larg + 10, y, larg, 28, 2, 2);
  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  doc.text("Signature du client", M + 4, y + 5);
  doc.text("Cachet et signature du garage", M + larg + 14, y + 5);

  if (f.annulee) {
    doc.setPage(1);
    doc.setTextColor(254, 202, 202);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(60);
    doc.text("ANNULÉE", W / 2, 160, { align: "center", angle: 30 });
  }

  piedDePage(doc, shopName, p.piedFacture);
  return doc;
}

/** Génère, enregistre dans Documents\<garage>\Factures et ouvre le PDF. */
export async function imprimer(type: "facture" | "garantie", f: Facture, shopName: string, p: Parametres): Promise<string> {
  const doc = type === "facture" ? facturePdf(f, shopName, p) : garantiePdf(f, shopName, p);
  const bytes = new Uint8Array(doc.output("arraybuffer"));
  const nom = type === "facture" ? `${f.numero}.pdf` : `${f.numeroGarantie}.pdf`;
  return backend.saveDocument("Factures", nom, bytes);
}

/** Génère, enregistre dans Documents\<garage>\Devis et ouvre le PDF du devis. */
export async function imprimerDevis(dv: Devis, shopName: string, p: Parametres): Promise<string> {
  const bytes = new Uint8Array(devisPdf(dv, shopName, p).output("arraybuffer"));
  return backend.saveDocument("Devis", `${dv.numero}.pdf`, bytes);
}
