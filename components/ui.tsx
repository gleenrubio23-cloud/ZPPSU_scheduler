/** Small shared pieces of markup used by many pages. */
import type { ReactNode } from 'react';
import { Pencil, Trash2, UserRound, type LucideIcon } from 'lucide-react';
import ConfirmButton from './ConfirmButton';

type Items = Record<string | number, string> | [string | number, string][];

/** <option> tags from id => label pairs, with an optional empty first choice. */
export function Opts({ items, placeholder }: { items: Items; placeholder?: string }) {
  const list = Array.isArray(items) ? items : Object.entries(items);
  return (
    <>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {list.map(([value, label]) => (
        <option key={String(value)} value={String(value)}>{label}</option>
      ))}
    </>
  );
}

/** A small form that posts hidden fields to a server action, with one button. */
export function ActionButton({
  action, fields, label, className = 'small', confirm, title,
}: {
  action: (form: FormData) => Promise<void>;
  fields: Record<string, string | number>;
  label: ReactNode;
  className?: string;
  confirm?: string;
  /** Tooltip and screen-reader name; needed when the label is only an icon. */
  title?: string;
}) {
  return (
    <form action={action} className="inline">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={String(value)} />
      ))}
      {confirm ? (
        <ConfirmButton className={className} message={confirm} title={title}>{label}</ConfirmButton>
      ) : (
        <button className={className} title={title} aria-label={title}>{label}</button>
      )}
    </form>
  );
}

export function Badge({ kind, children }: { kind: string; children: ReactNode }) {
  return <span className={`badge ${kind}`}>{children}</span>;
}

export function Bar({ percent }: { percent: number }) {
  return <div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, Math.round(percent)))}%` }} /></div>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div><label>{label}</label>{children}</div>;
}

// ---------- Icon buttons (the tooltip and screen-reader name carry the word) ----------
const ICON_SIZE = 16;

/** A small icon-only link button, e.g. Edit or Profile. */
export function IconLink({ href, icon: Icon, title }: { href: string; icon: LucideIcon; title: string }) {
  return (
    <a className="btn small ghost icon-btn" href={href} title={title} aria-label={title}>
      <Icon size={ICON_SIZE} aria-hidden />
    </a>
  );
}

export function EditLink({ href, title = 'Edit' }: { href: string; title?: string }) {
  return <IconLink href={href} icon={Pencil} title={title} />;
}

export function ProfileLink({ href, title = 'Profile' }: { href: string; title?: string }) {
  return <IconLink href={href} icon={UserRound} title={title} />;
}

/** A red trash-can button that asks before deleting. */
export function DeleteButton({
  action, fields, confirm, title = 'Delete',
}: {
  action: (form: FormData) => Promise<void>;
  fields: Record<string, string | number>;
  confirm?: string;
  title?: string;
}) {
  return (
    <ActionButton action={action} fields={fields} confirm={confirm} title={title}
      className="small danger icon-btn" label={<Trash2 size={ICON_SIZE} aria-hidden />} />
  );
}
