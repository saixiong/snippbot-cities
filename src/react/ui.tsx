/** The small parts every tab is made of. Nothing here knows about the town. */
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";

type Kids = { children?: ReactNode };
export const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** Dialogs open inside the view, so they carry its styles into any host page. */
export const RootContext = createContext<{ current: HTMLElement | null }>({
  current: null,
});

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, a[href], [tabindex="0"]';

export function Dialog({
  title,
  onClose,
  children,
  actions,
  typed,
}: Kids & {
  title: string;
  onClose: () => void;
  actions: ReactNode;
  /** Something was typed in it: a click beside it doesn't throw that away. */
  typed?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useRef(onClose);
  close.current = onClose;
  const root = useContext(RootContext);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("[data-first]")?.focus();
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
    return () => {
      if (before?.isConnected) before.focus();
      else
        root.current
          ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
          ?.focus();
    };
  }, [root]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close.current();
    }
    if (e.key !== "Tab" || !box.current) return;
    const all = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const [first, last] = [all[0], all[all.length - 1]];
    const at = document.activeElement;
    if (e.shiftKey ? at === first || at === box.current : at === last) {
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    }
  };
  const veil = (
    <div
      className="tv-veil"
      onPointerDown={(e) => e.target === e.currentTarget && !typed && onClose()}
    >
      <div
        ref={box}
        className="tv-glass tv-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        onKeyDown={key}
      >
        <h2 className="tv-h2" id={id}>
          {title}
        </h2>
        <div className="tv-dialog-body">{children}</div>
        <div className="tv-row tv-end">{actions}</div>
      </div>
    </div>
  );
  // Over the whole view, not only the part of the panel that scrolls.
  return root.current ? createPortal(veil, root.current) : veil;
}

export function Button({
  children,
  onClick,
  look,
  busy,
  disabled,
  pressed,
  first,
  label,
  submit,
}: Kids & {
  onClick?: () => void;
  look?: "main" | "danger" | "small";
  busy?: boolean;
  disabled?: boolean;
  pressed?: boolean;
  first?: boolean;
  label?: string;
  submit?: boolean;
}) {
  return (
    <button
      type={submit ? "submit" : "button"}
      className={cx("tv-btn", look && `tv-btn-${look}`)}
      aria-disabled={disabled || busy || undefined}
      aria-pressed={pressed}
      aria-busy={busy || undefined}
      aria-label={label}
      data-first={first || undefined}
      onClick={(e) => {
        if (disabled || busy) e.preventDefault();
        else onClick?.();
      }}
    >
      {children}
    </button>
  );
}
export const Link = ({ children, onClick }: Kids & { onClick: () => void }) => (
  <button type="button" className="tv-link" onClick={onClick}>
    {children}
  </button>
);
export const Pill = ({
  tone = "mute",
  children,
}: Kids & { tone?: "teal" | "amber" | "red" | "violet" | "blue" | "mute" }) => (
  <span className={`tv-pill tv-pill-${tone}`}>{children}</span>
);
export const Note = ({ children, tone }: Kids & { tone?: "warn" | "bad" }) => (
  <p className={cx("tv-note", tone && `tv-note-${tone}`)}>{children}</p>
);
export function Section({
  title,
  side,
  children,
}: Kids & { title: string; side?: ReactNode }) {
  const id = useId();
  return (
    <section className="tv-section" aria-labelledby={id}>
      <div className="tv-row">
        <h3 className="tv-h3 tv-grow" id={id}>
          {title}
        </h3>
        {side}
      </div>
      {children}
    </section>
  );
}

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}
/** A label, its control, and either the error or the hint. The control gets the ids to join them. */
export function Field({
  label,
  hint,
  error,
  count,
  children,
}: FieldProps & {
  count?: [number, number];
  children: (p: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
  }) => ReactNode;
}) {
  const id = useId();
  const about = error || hint ? `${id}-d` : undefined;
  return (
    <div className="tv-field">
      <div className="tv-row tv-label">
        <label htmlFor={id} className="tv-grow">
          {label}
        </label>
        {count && (
          <span
            className={cx("tv-count", count[0] > count[1] && "tv-too")}
            aria-hidden="true"
          >
            {count[0]}/{count[1]}
          </span>
        )}
      </div>
      {children({
        id,
        "aria-describedby": about,
        "aria-invalid": error ? true : undefined,
      })}
      {about && (
        <p id={about} className={error ? "tv-error" : "tv-hint"}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
export function TextField({
  value,
  onChange,
  limit,
  area,
  placeholder,
  ...f
}: FieldProps & {
  value: string;
  onChange: (v: string) => void;
  limit?: number;
  area?: number;
  placeholder?: string;
}) {
  return (
    <Field {...f} count={limit ? [[...value.trim()].length, limit] : undefined}>
      {(p) =>
        area ? (
          <Area
            {...p}
            className="tv-input"
            rows={area}
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <input
            {...p}
            className="tv-input"
            type="text"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
          />
        )
      }
    </Field>
  );
}
/** Grows with its text, so nothing hides behind a scroll bar. */
export function Area(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const e = ref.current;
    if (!e) return;
    e.style.height = "auto";
    if (e.scrollHeight) e.style.height = `${e.scrollHeight + 2}px`;
  }, [p.value]);
  return <textarea ref={ref} {...p} />;
}
export interface Option {
  id: string;
  name: string;
  group?: string;
}
export function SelectField({
  value,
  onChange,
  options,
  ...f
}: FieldProps & {
  value: string;
  onChange: (v: string) => void;
  options: readonly Option[];
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  const list = (g: string) =>
    options
      .filter((o) => (o.group ?? "") === g)
      .map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ));
  return (
    <Field {...f}>
      {(p) => (
        <select
          {...p}
          className="tv-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {groups.map((g) =>
            g ? (
              <optgroup key={g} label={g}>
                {list(g)}
              </optgroup>
            ) : (
              list(g)
            ),
          )}
        </select>
      )}
    </Field>
  );
}
export function NumberField({
  value,
  onChange,
  range,
  unit,
  ...f
}: FieldProps & {
  value: number;
  onChange: (v: number) => void;
  range: [number, number];
  unit?: string;
}) {
  // The text is kept as typed, so clearing the box to type a new number works.
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((t) =>
      Number(t) === value && t.trim()
        ? t
        : Number.isNaN(value)
          ? t
          : String(value),
    );
  }, [value]);
  return (
    <Field {...f}>
      {(p) => (
        <span className="tv-row">
          <input
            {...p}
            className="tv-input tv-number"
            type="number"
            inputMode="numeric"
            min={range[0]}
            max={range[1]}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              onChange(e.target.value.trim() ? Number(e.target.value) : NaN);
            }}
          />
          {unit && <span className="tv-hint">{unit}</span>}
        </span>
      )}
    </Field>
  );
}
export function Check({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="tv-check">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-describedby={hint ? `${id}-d` : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
      <div>
        <label htmlFor={id}>{label}</label>
        {hint && (
          <p className="tv-hint" id={`${id}-d`}>
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}
