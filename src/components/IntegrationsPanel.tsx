"use client";

import { useEffect, useReducer, useState } from "react";
import type { IntegrationCategory, IntegrationRegistry } from "@/lib/integrations/thirdParty";

const CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  payment: "Payment gateways",
  email: "Email services",
  analytics: "Analytics",
  social: "Social media",
};

/**
 * IntegrationsPanel — lists third-party integrations by category with their
 * connection status, and lets the user switch configured ones on or off.
 */
export default function IntegrationsPanel({ registry }: { registry: IntegrationRegistry }) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const off = registry.subscribe(refresh);
    return () => {
      off();
    };
  }, [registry]);

  return (
    <div className="flex flex-col gap-6">
      {(Object.keys(CATEGORY_LABELS) as IntegrationCategory[]).map((category) => {
        const items = registry.list(category);
        if (items.length === 0) return null;
        return (
          <section key={category} aria-labelledby={`integrations-${category}`}>
            <h2 id={`integrations-${category}`} className="mb-2 text-lg font-semibold">
              {CATEGORY_LABELS[category]}
            </h2>
            <ul className="flex flex-col gap-2">
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
                  <span>
                    {item.name}{" "}
                    <span className="text-xs text-gray-500" data-testid={`status-${item.id}`}>
                      {!item.configured ? "Not configured" : item.enabled ? "Connected" : "Disabled"}
                    </span>
                  </span>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={`Enable ${item.name}`}
                      checked={item.enabled}
                      disabled={!item.configured}
                      onChange={(e) => {
                        try {
                          registry.setEnabled(item.id, e.target.checked);
                          setError(null);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : String(err));
                        }
                      }}
                    />
                  </label>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
