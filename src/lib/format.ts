// Mise en forme des montants, dates et montant en lettres (français).

const nf = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nfInt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Espaces insécables remplacées par des espaces normales (compatibles PDF). */
function plainSpaces(s: string): string {
  return s.replace(/[\u00a0\u202f]/g, " ");
}

/** 12500 -> "12 500,00" */
export function montant(n: number): string {
  return plainSpaces(nf.format(n || 0));
}

/** 12500 -> "12 500,00 DA" */
export function dinars(n: number): string {
  return `${montant(n)} DA`;
}

export function entier(n: number | null | undefined): string {
  if (n === null || n === undefined) return "";
  return plainSpaces(nfInt.format(n));
}

/** "2026-12-21" ou ISO -> "21/12/2026" */
export function dateFr(d: string | null | undefined): string {
  if (!d) return "";
  const [y, m, j] = d.slice(0, 10).split("-");
  return `${j}/${m}/${y}`;
}

/** Ajoute une durée à une date "YYYY-MM-DD". */
export function ajouterDuree(date: string, duree: number, unite: "jours" | "mois"): string {
  const [y, m, j] = date.split("-").map(Number);
  // En mois : si le jour n'existe pas dans le mois d'arrivée (30 février), on prend le dernier jour du mois.
  const d =
    unite === "jours"
      ? new Date(y, m - 1, j + duree)
      : new Date(y, m - 1 + duree, Math.min(j, new Date(y, m + duree, 0).getDate()));
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const jj = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${jj}`;
}

// ---------- Montant en lettres ----------

const UNITES = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
  "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
  "dix-sept", "dix-huit", "dix-neuf",
];
const DIZAINES = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

/** 0..99 */
function moinsDeCent(n: number): string {
  if (n < 20) return UNITES[n];
  const d = Math.floor(n / 10);
  const u = n % 10;
  if (d <= 6) {
    if (u === 0) return DIZAINES[d];
    if (u === 1) return `${DIZAINES[d]} et un`;
    return `${DIZAINES[d]}-${UNITES[u]}`;
  }
  if (d === 7) {
    // 70..79 = soixante + 10..19
    if (u === 1) return "soixante et onze";
    return `soixante-${UNITES[10 + u]}`;
  }
  // 80..99
  if (n === 80) return "quatre-vingts";
  return `quatre-vingt-${UNITES[n - 80]}`;
}

/** 0..999 ; `final` = le nombre n'est suivi de rien (accord de "cents"/"vingts"). */
function moinsDeMille(n: number, final: boolean): string {
  const c = Math.floor(n / 100);
  const r = n % 100;
  let txt = "";
  if (c === 1) txt = "cent";
  else if (c > 1) txt = `${UNITES[c]} cent${r === 0 && final ? "s" : ""}`;
  if (r > 0) {
    let rTxt = moinsDeCent(r);
    if (r === 80 && !final) rTxt = "quatre-vingt";
    txt = txt ? `${txt} ${rTxt}` : rTxt;
  }
  return txt;
}

/** Entier positif en lettres. Au-delà du million : « milliard », comme au Journal officiel (jamais « billion »). */
export function nombreEnLettres(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "zéro";
  const milliards = Math.floor(n / 1e9);
  const millions = Math.floor((n % 1e9) / 1e6);
  const milliers = Math.floor((n % 1e6) / 1e3);
  const reste = n % 1e3;
  const parts: string[] = [];
  if (milliards) parts.push(`${nombreEnLettres(milliards)} milliard${milliards > 1 ? "s" : ""}`);
  if (millions) parts.push(`${moinsDeMille(millions, true)} million${millions > 1 ? "s" : ""}`);
  if (milliers) parts.push(milliers === 1 ? "mille" : `${moinsDeMille(milliers, false)} mille`);
  if (reste) parts.push(moinsDeMille(reste, true));
  return parts.join(" ");
}

/**
 * Rédaction du Journal officiel algérien : « un million de dinars », mais « un million cinq cent mille dinars ».
 * 12500.5 -> "Douze mille cinq cents dinars algériens et cinquante centimes"
 */
export function dinarsEnLettres(total: number): string {
  const cents = Math.round(total * 100);
  const da = Math.floor(cents / 100);
  const c = cents % 100;
  const de = da >= 1e6 && da % 1e6 === 0 ? "de " : "";
  let txt = `${nombreEnLettres(da)} ${de}dinar${da > 1 ? "s" : ""} algérien${da > 1 ? "s" : ""}`;
  if (c > 0) txt += ` et ${nombreEnLettres(c)} centime${c > 1 ? "s" : ""}`;
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}
