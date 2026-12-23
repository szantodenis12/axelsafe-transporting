"use client";

import { useState } from "react";
import { FieldError } from "@/components/admin/kit/client";

export const FUEL_CATEGORY = "Combustibil";

/**
 * Category select + the two fuel fields ("Litri", "Kilometraj la alimentare"), shown only for "Combustibil".
 * Used by the expense form and the vendor invoice form; renders into their 12-column grid.
 */
export function CategoryFuelFields({
  categories,
  defaultCategory,
  defaultLiters,
  defaultKm,
  placeholder,
  categoryClass,
  fuelClass = "col-span-6 md:col-span-4",
}: {
  categories: string[];
  defaultCategory?: string;
  defaultLiters?: number | string;
  defaultKm?: number | string;
  placeholder?: string;
  categoryClass: string;
  fuelClass?: string;
}) {
  const [category, setCategory] = useState(defaultCategory ?? (placeholder !== undefined ? "" : (categories[0] ?? "")));
  return (
    <>
      <div className={categoryClass}>
        <label className="a-field-label" htmlFor="category">
          Categorie<span className="text-[var(--tone-red-fg)]"> *</span>
        </label>
        <select id="category" name="category" value={category} onChange={(e) => setCategory(e.target.value)} className="a-select">
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <FieldError name="category" />
      </div>
      {category === FUEL_CATEGORY ? (
        <>
          <div className={fuelClass}>
            <label className="a-field-label" htmlFor="liters">
              Litri
            </label>
            <input id="liters" name="liters" inputMode="decimal" defaultValue={defaultLiters ?? ""} className="a-input" placeholder="ex. 450" />
            <FieldError name="liters" />
          </div>
          <div className={fuelClass}>
            <label className="a-field-label" htmlFor="odometerKm">
              Kilometraj la alimentare
            </label>
            <input id="odometerKm" name="odometerKm" inputMode="numeric" defaultValue={defaultKm ?? ""} className="a-input" placeholder="ex. 418.050" />
            <p className="a-field-hint">Alege și vehiculul: calculăm consumul (l/100 km).</p>
            <FieldError name="odometerKm" />
          </div>
        </>
      ) : null}
    </>
  );
}
