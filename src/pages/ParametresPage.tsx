import { useEffect, useState } from "react";
import { FolderOpen, HardDriveDownload, HardDriveUpload, KeyRound, Lock, Save, ShieldOff, Usb } from "lucide-react";
import { ConfirmDialog } from "../components/ui/dialog";
import { useStore } from "../lib/store";
import { backend, errorMessage } from "../lib/backend";
import type { Parametres, UniteGarantie } from "../lib/types";
import { NOMBRE_INVALIDE, parseNumber, saisieInvalide, today } from "../lib/utils";
import { apercuNumero, prochainNumeroAnnee } from "../lib/billing";
import { PageHeader } from "../components/Layout";
import { Badge, Card, CardBody, CardHeader } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Field, Input, Select, Textarea } from "../components/ui/input";
import { useToast } from "../components/ui/toast";

export function ParametresPage() {
  const { db, info, update } = useStore();
  const toast = useToast();
  const [form, setForm] = useState<Parametres>(db.parametres);
  useEffect(() => setForm(db.parametres), [db.parametres]);

  const set = (k: keyof Parametres) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  function enregistrer() {
    for (const v of [form.tauxTvaDefaut, form.garantieDureeDefaut].map(String)) {
      if (!v.trim() || saisieInvalide(v)) return toast.error(`TVA ou durée de garantie. ${NOMBRE_INVALIDE}`);
    }
    update((d) => {
      d.parametres = {
        ...d.parametres,
        ...form,
        tauxTvaDefaut: parseNumber(String(form.tauxTvaDefaut)),
        garantieDureeDefaut: Math.round(parseNumber(String(form.garantieDureeDefaut))),
        validiteDevisJours: Math.max(1, Math.round(parseNumber(String(form.validiteDevisJours)))),
        compteurs: d.parametres.compteurs, // jamais modifié ici
      };
    });
    toast.success("Paramètres enregistrés.");
  }

  return (
    <>
      <PageHeader title="Paramètres" />
      <div className="grid grid-cols-2 gap-6">
        <Card>
          <CardHeader title="Garage" description="Coordonnées imprimées sous le nom sur les factures et garanties." />
          <CardBody className="grid grid-cols-2 gap-4">
            <Field label="Nom du garage" hint="Intégré au logiciel, il ne peut pas être modifié ici." className="col-span-2">
              <Input value={info.shopName} disabled />
            </Field>
            <Field label="Adresse" className="col-span-2">
              <Input value={form.adresse} onChange={set("adresse")} />
            </Field>
            <Field label="Téléphone">
              <Input value={form.telephone} onChange={set("telephone")} />
            </Field>
            <Field label="E-mail">
              <Input value={form.email} onChange={set("email")} />
            </Field>
            <Field label="RC (registre du commerce)">
              <Input value={form.rc} onChange={set("rc")} />
            </Field>
            <Field label="NIF">
              <Input value={form.nif} onChange={set("nif")} />
            </Field>
            <Field label="NIS">
              <Input value={form.nis} onChange={set("nis")} />
            </Field>
            <Field label="Article d'imposition (AI)">
              <Input value={form.art} onChange={set("art")} />
            </Field>
            <Field label="Pied de page des documents" className="col-span-2">
              <Input value={form.piedFacture} onChange={set("piedFacture")} />
            </Field>
          </CardBody>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Factures, devis et garanties" description="Valeurs proposées sur chaque nouveau document." />
            <CardBody className="grid grid-cols-3 gap-4">
              <Field label="Taux de TVA (%)">
                <Input inputMode="decimal" value={String(form.tauxTvaDefaut)} onChange={set("tauxTvaDefaut")} />
              </Field>
              <Field label="Durée de garantie">
                <Input inputMode="numeric" value={String(form.garantieDureeDefaut)} onChange={set("garantieDureeDefaut")} />
              </Field>
              <Field label="Unité">
                <Select value={form.garantieUniteDefaut} onChange={(e) => setForm({ ...form, garantieUniteDefaut: e.target.value as UniteGarantie })}>
                  <option value="jours">Jours</option>
                  <option value="mois">Mois</option>
                </Select>
              </Field>
              <Field label="Validité des devis (jours)">
                <Input inputMode="numeric" value={String(form.validiteDevisJours)} onChange={set("validiteDevisJours")} />
              </Field>
              <Field label="Conditions de garantie" className="col-span-3">
                <Textarea value={form.conditionsGarantie} onChange={set("conditionsGarantie")} className="min-h-28" />
              </Field>
            </CardBody>
          </Card>
          <div className="flex justify-end">
            <Button onClick={enregistrer}>
              <Save /> Enregistrer les paramètres
            </Button>
          </div>
          <NumerotationCard />
          <SecuriteCard />
          <SauvegardesCard />
        </div>
      </div>
    </>
  );
}

function SecuriteCard() {
  const { info, setInfo } = useStore();
  const toast = useToast();
  const [mode, setMode] = useState<"" | "activer" | "changer" | "desactiver">("");
  const [username, setUsername] = useState("");
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function reset(m: typeof mode) {
    setMode(m);
    setUsername("");
    setCurrent("");
    setPw("");
    setPw2("");
    setError("");
  }

  async function valider() {
    setError("");
    const enable = mode !== "desactiver";
    if (enable) {
      if (mode === "activer" && !username.trim()) return setError("Saisissez un nom d'utilisateur.");
      if (pw.length < 6) return setError("Le mot de passe doit contenir au moins 6 caractères.");
      if (pw !== pw2) return setError("Les deux mots de passe ne correspondent pas.");
    }
    setBusy(true);
    try {
      await backend.setAuth(enable, username, enable ? pw : "", current);
      setInfo((i) => ({ ...i, authEnabled: enable }));
      toast.success(
        mode === "activer" ? "Connexion activée." : mode === "changer" ? "Mot de passe modifié." : "Connexion désactivée.",
      );
      reset("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Sécurité"
        description="Les données sont toujours chiffrées. Avec la connexion activée, personne ne peut les lire sans le mot de passe."
        actions={info.authEnabled ? <Badge tone="green">Connexion activée</Badge> : <Badge>Connexion désactivée</Badge>}
      />
      <CardBody className="flex flex-col gap-4">
        {mode === "" && (
          <div className="flex flex-wrap gap-2">
            {info.authEnabled ? (
              <>
                <Button variant="outline" onClick={() => reset("changer")}>
                  <KeyRound /> Changer le mot de passe
                </Button>
                <Button variant="outline" onClick={() => reset("desactiver")}>
                  <ShieldOff /> Désactiver la connexion
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => reset("activer")}>
                <Lock /> Activer la connexion
              </Button>
            )}
          </div>
        )}
        {mode !== "" && (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void valider();
            }}
          >
            {info.authEnabled && (
              <Field label="Mot de passe actuel">
                <Input type="password" autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} />
              </Field>
            )}
            {mode !== "desactiver" && (
              <>
                <Field label="Nom d'utilisateur" hint={mode === "changer" ? "Peut être le même qu'avant." : undefined}>
                  <Input autoFocus={!info.authEnabled} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="admin" />
                </Field>
                <Field label="Nouveau mot de passe">
                  <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
                </Field>
                <Field label="Confirmer le mot de passe">
                  <Input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
                </Field>
                <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Notez ce mot de passe en lieu sûr : sans lui, les données ne peuvent pas être récupérées.
                </p>
              </>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => reset("")}>
                Annuler
              </Button>
              <Button type="submit" disabled={busy}>
                Valider
              </Button>
            </div>
          </form>
        )}
      </CardBody>
    </Card>
  );
}

function NumerotationCard() {
  const { db, update } = useStore();
  const toast = useToast();
  const annee = today().slice(0, 4);
  const [valeur, setValeur] = useState(String(prochainNumeroAnnee(db, annee)));
  useEffect(() => setValeur(String(prochainNumeroAnnee(db, annee))), [db, annee]);
  const n = Number(valeur.trim());
  const valide = Number.isInteger(n) && n >= 1;

  return (
    <Card>
      <CardHeader
        title="Numérotation des factures"
        description="Pour continuer après vos anciennes factures papier. Le compteur repart à 1 chaque nouvelle année."
      />
      <CardBody className="flex flex-col gap-3">
        <div className="flex items-end gap-2">
          <Field
            label={`Prochain numéro ${annee}`}
            error={valeur.trim() && !valide ? "Saisissez un nombre entier à partir de 1." : undefined}
            className="flex-1"
          >
            <Input inputMode="numeric" value={valeur} onChange={(e) => setValeur(e.target.value)} />
          </Field>
          <Button
            variant="outline"
            disabled={!valide}
            onClick={() => {
              update((d) => {
                d.parametres.compteurs[annee] = n - 1;
              });
              toast.success("Numérotation enregistrée.");
            }}
          >
            <Save /> Enregistrer
          </Button>
        </div>
        <p className="text-xs text-slate-500">
          Prochaine facture : <span className="font-medium text-slate-700">{apercuNumero(db, today())}</span>. Un numéro déjà
          utilisé est sauté automatiquement.
        </p>
      </CardBody>
    </Card>
  );
}

function SauvegardesCard() {
  const { info } = useStore();
  const toast = useToast();
  const [confirmer, setConfirmer] = useState(false);

  async function copierUsb() {
    try {
      const p = await backend.exporterSauvegarde();
      if (p) toast.success(`Sauvegarde copiée : ${p}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function restaurer() {
    try {
      const p = await backend.importerSauvegarde();
      if (!p) return;
      toast.success("Sauvegarde restaurée. L'application redémarre.");
      setTimeout(() => window.location.reload(), 800);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <Card>
      <CardHeader title="Sauvegardes" description="Une copie est faite automatiquement à chaque démarrage (15 dernières conservées)." />
      <CardBody className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={copierUsb}>
            <Usb /> Copier sur une clé USB
          </Button>
          <Button variant="outline" onClick={() => setConfirmer(true)}>
            <HardDriveUpload /> Restaurer une sauvegarde
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                const p = await backend.backupNow();
                toast.success(`Sauvegarde créée : ${p}`);
              } catch (e) {
                toast.error(errorMessage(e));
              }
            }}
          >
            <HardDriveDownload /> Sauvegarde sur ce PC
          </Button>
          <Button variant="outline" size="sm" onClick={() => backend.openBackupsFolder().catch((e) => toast.error(errorMessage(e)))}>
            <FolderOpen /> Ouvrir le dossier des sauvegardes
          </Button>
        </div>
        <p className="text-xs text-slate-500">
          Données : <span className="font-mono">{info.dataDir}</span>
        </p>
      </CardBody>
      <ConfirmDialog
        open={confirmer}
        onClose={() => setConfirmer(false)}
        title="Restaurer une sauvegarde ?"
        message={
          <>
            <p>Les données actuelles seront remplacées par celles de la sauvegarde choisie.</p>
            <p className="mt-2">
              Avant cela, une copie des données actuelles est faite dans le dossier des sauvegardes. Si la sauvegarde a un mot de passe, il sera demandé au redémarrage.
            </p>
          </>
        }
        confirmLabel="Choisir le fichier"
        onConfirm={() => void restaurer()}
      />
    </Card>
  );
}
