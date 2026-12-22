// Champ texte avec suggestions pendant la saisie. On peut choisir une suggestion
// ou taper une valeur nouvelle (elle sera ajoutée à la liste à l'enregistrement).

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { cn, normalize } from "../../lib/utils";
import { Input } from "./input";

const MAX = 50;

export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  autoFocus,
  className,
  icon,
}: {
  icon?: (option: string) => ReactNode;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  // Commence par les entrées qui débutent par la saisie, puis celles qui la contiennent.
  const filtrees = useMemo(() => {
    const q = normalize(value);
    const tri = [...options].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
    if (!q) return tri.slice(0, MAX);
    const debut = tri.filter((o) => normalize(o).startsWith(q));
    const dedans = tri.filter((o) => !normalize(o).startsWith(q) && normalize(o).includes(q));
    return [...debut, ...dedans].slice(0, MAX);
  }, [value, options]);
  const exact = options.find((o) => normalize(o) === normalize(value));
  const nouveau = value.trim() !== "" && !exact;

  // La liste est en position fixe pour ne pas être coupée par une fenêtre de dialogue.
  useLayoutEffect(() => {
    if (!open) return;
    const maj = () => ref.current && setRect(ref.current.getBoundingClientRect());
    maj();
    window.addEventListener("resize", maj);
    window.addEventListener("scroll", maj, true);
    return () => {
      window.removeEventListener("resize", maj);
      window.removeEventListener("scroll", maj, true);
    };
  }, [open]);

  useEffect(() => setActive(0), [value]);

  function choisir(v: string) {
    onChange(v);
    setOpen(false);
  }

  const visible = open && !disabled && (filtrees.length > 0 || nouveau);
  const enBas = rect ? window.innerHeight - rect.bottom > 240 || rect.top < 240 : true;

  return (
    <div className={cn("relative", className)}>
      <Input
        ref={ref}
        value={value}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        autoComplete="off"
        className={cn("pr-8", icon && exact && "pl-10")}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, filtrees.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && visible && filtrees[active]) {
            e.preventDefault(); // ne pas valider le formulaire
            choisir(filtrees[active]);
          } else if (e.key === "Escape" && visible) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {icon && exact && <span className="pointer-events-none absolute top-1/2 left-2 flex -translate-y-1/2">{icon(exact)}</span>}
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-slate-400" />
      {visible && rect && (
        <ul
          className="fixed z-[60] max-h-60 overflow-y-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg"
          style={{
            left: rect.left,
            width: rect.width,
            ...(enBas ? { top: rect.bottom + 4 } : { bottom: window.innerHeight - rect.top + 4 }),
          }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {filtrees.map((o, i) => (
            <li
              key={o}
              className={cn("flex cursor-pointer items-center gap-2 px-3 py-1.5", i === active ? "bg-blue-50 text-blue-800" : "text-slate-700 hover:bg-slate-50")}
              onMouseEnter={() => setActive(i)}
              onClick={() => choisir(o)}
            >
              {icon?.(o)}
              {o}
            </li>
          ))}
          {nouveau && (
            <li className="flex items-center gap-1.5 border-t border-slate-100 px-3 py-1.5 text-xs text-slate-500">
              <Plus className="size-3.5" /> « {value.trim()} » sera ajouté à la liste
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
