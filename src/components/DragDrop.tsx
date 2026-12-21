"use client";

import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { useSortable } from "@/hooks/useSortable";
import { fileAccepted } from "@/lib/dragDrop";

/**
 * SortableList — a list the user can reorder by dragging the handle with a
 * mouse or finger, or with the keyboard. Shows a live preview while dragging.
 */
export function SortableList<T>({
  items,
  getKey,
  getLabel,
  onReorder,
  renderItem,
  label,
}: {
  items: T[];
  getKey: (item: T) => string;
  getLabel?: (item: T) => string;
  onReorder: (items: T[]) => void;
  renderItem: (item: T) => ReactNode;
  label: string;
}) {
  const { preview, drag, announcement, getItemProps, getHandleProps } = useSortable({ items, getKey, getLabel, onReorder: (next) => onReorder(next) });
  return (
    <>
      <ul aria-label={label} className="flex flex-col gap-2">
        {preview.map((item) => {
          const index = items.indexOf(item);
          return (
            <li
              key={getKey(item)}
              {...getItemProps(item, index)}
              className={`flex items-center gap-2 rounded-lg border p-2 transition-shadow ${drag?.from === index ? "opacity-60 shadow-lg ring-2 ring-indigo-500" : "border-gray-200 dark:border-gray-700"}`}
            >
              <span {...getHandleProps(item, index)} className="min-h-[44px] min-w-[44px] select-none text-center leading-[44px] text-gray-500">
                ⠿
              </span>
              {renderItem(item)}
            </li>
          );
        })}
      </ul>
      <p role="status" aria-live="assertive" className="sr-only">
        {announcement}
      </p>
    </>
  );
}

/**
 * DropZone — accepts files dropped onto it or picked with the browse button
 * (keyboard and touch users), filtered by type and count, and highlights
 * while something is dragged over it.
 */
export function DropZone({
  onFiles,
  accept = [],
  maxFiles = 10,
  label = "Drop files here",
}: {
  onFiles: (files: File[]) => void;
  accept?: string[];
  maxFiles?: number;
  label?: string;
}) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const depth = useRef(0); // dragenter/leave fire for children too
  const inputId = useId();

  const take = (list: FileList | File[]) => {
    const files = Array.from(list);
    const accepted = files.filter((f) => fileAccepted(f, accept));
    const rejected = files.length - accepted.length;
    const kept = accepted.slice(0, maxFiles);
    const problems = [
      ...(rejected ? [`${rejected} file${rejected === 1 ? "" : "s"} not accepted (allowed: ${accept.join(", ")}).`] : []),
      ...(accepted.length > maxFiles ? [`Only ${maxFiles} file${maxFiles === 1 ? "" : "s"} can be added at once.`] : []),
    ];
    setError(problems.length ? problems.join(" ") : null);
    if (kept.length) onFiles(kept);
  };

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");

  return (
    <div
      data-over={over || undefined}
      onDragEnter={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth.current++;
        setOver(true);
      }}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        take(e.dataTransfer.files);
      }}
      className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-sm ${over ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950" : "border-gray-300 dark:border-gray-600"}`}
    >
      <p>{label}</p>
      <label htmlFor={inputId} className="cursor-pointer rounded bg-indigo-600 px-3 py-2 text-white focus-within:ring-2">
        Browse files
      </label>
      <input
        id={inputId}
        type="file"
        multiple={maxFiles > 1}
        accept={accept.join(",") || undefined}
        className="sr-only"
        onChange={(e) => {
          if (e.target.files) take(e.target.files);
          e.target.value = "";
        }}
      />
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
