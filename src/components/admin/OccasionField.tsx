import React from 'react';

/** Special days a contribution can be made for (codes match the server) */
export const OCCASIONS = [
  { code: 'BIRTHDAY', label: 'Birthday', icon: '🎂', hint: "Whose birthday? e.g. Riya's 5th birthday" },
  { code: 'ANNIVERSARY', label: 'Anniversary', icon: '💐', hint: 'e.g. 10th wedding anniversary' },
  { code: 'IN_MEMORY', label: 'In memory', icon: '🕯️', hint: 'In memory of …' },
  { code: 'FESTIVAL', label: 'Festival', icon: '🪔', hint: 'e.g. Diwali, Raja, Eid' },
  { code: 'OTHER', label: 'Special day', icon: '✨', hint: 'What is the occasion?' }
] as const;

const byCode = (code?: string | null) => OCCASIONS.find((o) => o.code === code);
const byLabel = (label?: string | null) => OCCASIONS.find((o) => o.label === label);

/** "🎂 Birthday – Riya's 5th birthday" from a code (or a label, as public lists send it) and an optional note */
export function occasionText(codeOrLabel?: string | null, note?: string | null): string {
  const o = byCode(codeOrLabel) ?? byLabel(codeOrLabel);
  if (!o) return '';
  return `${o.icon} ${o.label}${note ? ` – ${note}` : ''}`;
}

/** Small chip for lists; the note (if any) shows on hover */
export const OccasionChip: React.FC<{ occasion?: string | null; note?: string | null }> = ({ occasion, note }) => {
  const o = byCode(occasion) ?? byLabel(occasion);
  if (!o) return null;
  return <span className="occasion-chip" title={note ? `${o.label}: ${note}` : o.label}>{o.icon} {o.label}</span>;
};

/** Optional special day with a short note, e.g. Birthday – "Riya's 5th birthday" */
export const OccasionField: React.FC<{
  value: string;
  note: string;
  onChange: (occasion: string, note: string) => void;
  disabled?: boolean;
  idPrefix: string;
}> = ({ value, note, onChange, disabled, idPrefix }) => {
  const chosen = byCode(value);
  return (
    <div className="occasion-field">
      <div className="ap-quick occasion-options" role="radiogroup" aria-label="Special occasion">
        <button type="button" role="radio" aria-checked={!value} className={`ap-chip ${!value ? 'active' : ''}`} disabled={disabled}
          onClick={() => onChange('', '')}>None</button>
        {OCCASIONS.map((o) => (
          <button key={o.code} type="button" role="radio" aria-checked={value === o.code} className={`ap-chip ${value === o.code ? 'active' : ''}`}
            disabled={disabled} onClick={() => onChange(o.code, value === o.code ? note : '')}>
            {o.icon} {o.label}
          </button>
        ))}
      </div>
      {chosen && (
        <input id={`${idPrefix}-occasion-note`} className="form-input occasion-note" maxLength={200} value={note} disabled={disabled}
          placeholder={chosen.hint} aria-label={`${chosen.label} note`} onChange={(e) => onChange(value, e.target.value)} />
      )}
    </div>
  );
};
