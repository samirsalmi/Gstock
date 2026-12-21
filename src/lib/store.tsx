// État global : le document de données en mémoire + enregistrement chiffré à chaque modification.

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { backend, errorMessage } from "./backend";
import type { AppInfo, Db } from "./types";
import { useToast } from "../components/ui/toast";

interface StoreValue {
  db: Db;
  info: AppInfo;
  /** Applique une modification à une copie, l'affiche et l'enregistre. Renvoie le résultat de `fn`. */
  update: <T>(fn: (draft: Db) => T) => T;
  lock: () => Promise<void>;
  setInfo: (fn: (i: AppInfo) => AppInfo) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({
  initial,
  info: initialInfo,
  onLock,
  children,
}: {
  initial: Db;
  info: AppInfo;
  onLock: () => void;
  children: ReactNode;
}) {
  const [db, setDb] = useState<Db>(initial);
  const [info, setInfoState] = useState<AppInfo>(initialInfo);
  const setInfo = useCallback((fn: (i: AppInfo) => AppInfo) => setInfoState(fn), []);
  const dbRef = useRef(db);
  const saving = useRef<Promise<void>>(Promise.resolve());
  const toast = useToast();

  const update = useCallback(
    <T,>(fn: (draft: Db) => T): T => {
      const draft = structuredClone(dbRef.current);
      const result = fn(draft); // peut lever une erreur : rien n'est alors modifié
      dbRef.current = draft;
      setDb(draft);
      const json = JSON.stringify(draft);
      // Les enregistrements sont faits l'un après l'autre, dans l'ordre.
      saving.current = saving.current
        .then(() => backend.save(json))
        .catch((e) => toast.error(`Échec de l'enregistrement : ${errorMessage(e)}`));
      return result;
    },
    [toast],
  );

  const lock = useCallback(async () => {
    await saving.current;
    await backend.lock();
    onLock();
  }, [onLock]);

  return <StoreContext.Provider value={{ db, info, update, lock, setInfo }}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(StoreContext);
  if (!v) throw new Error("useStore hors de StoreProvider");
  return v;
}
