"use client";

import { useState } from "react";
import {
  OPERATORS,
  OPERATOR_LABELS,
  newId,
  type Condition,
  type FieldDef,
  type Group,
  type Operator,
  type Query,
  type SavedFilter,
} from "@/lib/filterBuilder";

const field = "rounded border border-gray-300 dark:border-gray-600 bg-transparent px-2 py-1 text-sm";

function updateNode(group: Group, id: string, fn: (node: Condition | Group) => Condition | Group | null): Group {
  const children = group.children
    .map((child) => (child.id === id ? fn(child) : child.kind === "group" ? updateNode(child, id, fn) : child))
    .filter((c): c is Condition | Group => c !== null);
  return { ...group, children };
}

function ValueInput<T>({ def, condition, onChange }: { def: FieldDef<T>; condition: Condition; onChange: (value: unknown) => void }) {
  const label = `Value for ${def.label}`;
  if (condition.op === "isEmpty") return null;
  const type = def.type === "number" ? "number" : def.type === "date" ? "date" : "text";
  if (condition.op === "between") {
    const [a, b] = (condition.value as [unknown, unknown] | undefined) ?? ["", ""];
    return (
      <span className="flex items-center gap-1">
        <input aria-label={`${label} (from)`} type={type} className={field} value={String(a ?? "")} onChange={(e) => onChange([e.target.value, b])} />
        and
        <input aria-label={`${label} (to)`} type={type} className={field} value={String(b ?? "")} onChange={(e) => onChange([a, e.target.value])} />
      </span>
    );
  }
  if (def.type === "enum") {
    const multiple = condition.op === "in";
    const value = multiple ? ((condition.value as string[]) ?? []) : String(condition.value ?? "");
    return (
      <select
        aria-label={label}
        multiple={multiple}
        className={field}
        value={value}
        onChange={(e) => onChange(multiple ? Array.from(e.target.selectedOptions, (o) => o.value) : e.target.value)}
      >
        {!multiple && <option value="">Choose…</option>}
        {def.options?.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }
  return <input aria-label={label} type={type} className={field} value={String(condition.value ?? "")} onChange={(e) => onChange(e.target.value)} />;
}

function GroupEditor<T>({ group, fields, depth, onChange, onRemove }: { group: Group; fields: FieldDef<T>[]; depth: number; onChange: (g: Group) => void; onRemove?: () => void }) {
  const set = (id: string, fn: (node: Condition | Group) => Condition | Group | null) => onChange(updateNode(group, id, fn));
  const addCondition = () =>
    onChange({ ...group, children: [...group.children, { kind: "condition", id: newId(), field: fields[0].key, op: OPERATORS[fields[0].type][0] }] });
  const addGroup = () =>
    onChange({ ...group, children: [...group.children, { kind: "group", id: newId(), combinator: group.combinator === "and" ? "or" : "and", children: [] }] });

  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border border-gray-200 dark:border-gray-700 p-3" aria-label={depth === 0 ? "Filter" : `Group ${group.id}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={!!group.negate} onChange={(e) => onChange({ ...group, negate: e.target.checked })} />
          Not
        </label>
        <select aria-label="Match" className={field} value={group.combinator} onChange={(e) => onChange({ ...group, combinator: e.target.value as Group["combinator"] })}>
          <option value="and">All of (AND)</option>
          <option value="or">Any of (OR)</option>
        </select>
        {onRemove && (
          <button type="button" className="ml-auto underline" onClick={onRemove}>
            Remove group
          </button>
        )}
      </div>
      {group.children.map((child) =>
        child.kind === "group" ? (
          <GroupEditor key={child.id} group={child} fields={fields} depth={depth + 1} onChange={(g) => set(child.id, () => g)} onRemove={() => set(child.id, () => null)} />
        ) : (
          (() => {
            const def = fields.find((f) => f.key === child.field) ?? fields[0];
            return (
              <div key={child.id} className="flex flex-wrap items-center gap-2" role="group" aria-label={`Condition on ${def.label}`}>
                <select
                  aria-label="Field"
                  className={field}
                  value={child.field}
                  onChange={(e) => {
                    const next = fields.find((f) => f.key === e.target.value)!;
                    set(child.id, () => ({ ...child, field: next.key, op: OPERATORS[next.type][0], value: undefined }));
                  }}
                >
                  {fields.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <select aria-label="Operator" className={field} value={child.op} onChange={(e) => set(child.id, () => ({ ...child, op: e.target.value as Operator, value: undefined }))}>
                  {OPERATORS[def.type].map((op) => (
                    <option key={op} value={op}>
                      {OPERATOR_LABELS[op]}
                    </option>
                  ))}
                </select>
                <ValueInput def={def} condition={child} onChange={(value) => set(child.id, () => ({ ...child, value }))} />
                <button type="button" aria-label={`Remove condition on ${def.label}`} className="underline" onClick={() => set(child.id, () => null)}>
                  Remove
                </button>
              </div>
            );
          })()
        ),
      )}
      <div className="flex gap-3 text-sm">
        <button type="button" className="underline" onClick={addCondition}>
          Add condition
        </button>
        {depth < 3 && (
          <button type="button" className="underline" onClick={addGroup}>
            Add group
          </button>
        )}
      </div>
    </fieldset>
  );
}

/**
 * FilterBuilder — edits a nested AND/OR query over typed fields, reports
 * validation problems, and saves or applies named filters.
 */
export default function FilterBuilder<T>({
  fields,
  query,
  onChange,
  problems = [],
  saved = [],
  onSave,
  onApplySaved,
  onDeleteSaved,
}: {
  fields: FieldDef<T>[];
  query: Query;
  onChange: (query: Query) => void;
  problems?: string[];
  saved?: SavedFilter[];
  onSave?: (name: string) => void;
  onApplySaved?: (filter: SavedFilter) => void;
  onDeleteSaved?: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <GroupEditor group={query} fields={fields} depth={0} onChange={onChange} />
      {problems.length > 0 && (
        <ul role="alert" className="text-sm text-red-600">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {onSave && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              onSave(name);
              setName("");
              setSaveError(null);
            } catch (err) {
              setSaveError(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          <input aria-label="Filter name" className={field} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="rounded bg-indigo-600 px-3 py-1 text-sm text-white" disabled={problems.length > 0}>
            Save filter
          </button>
          {saveError && <span role="status" className="text-sm text-red-600">{saveError}</span>}
        </form>
      )}
      {saved.length > 0 && (
        <ul aria-label="Saved filters" className="flex flex-col gap-1 text-sm">
          {saved.map((f) => (
            <li key={f.name} className="flex items-center gap-2">
              <button type="button" className="underline" onClick={() => onApplySaved?.(f)}>
                {f.name}
              </button>
              {onDeleteSaved && (
                <button type="button" aria-label={`Delete saved filter ${f.name}`} onClick={() => onDeleteSaved(f.name)}>
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
