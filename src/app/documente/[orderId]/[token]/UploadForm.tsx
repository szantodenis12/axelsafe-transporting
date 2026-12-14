"use client";

import { useActionState, useRef, useState } from "react";
import { uploadCarrierDocs } from "./actions";
import { ACCEPT, CARRIER_DOC_TYPES, MAX_FILE_BYTES, MAX_TOTAL_BYTES, type UploadState } from "./shared";

const idle: UploadState = { status: "idle" };
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

export function UploadForm({ orderId, token, defaultDocType }: { orderId: string; token: string; defaultDocType: string }) {
  const [state, action, pending] = useActionState(uploadCarrierDocs.bind(null, orderId, token), idle);
  const [picked, setPicked] = useState<File[]>([]);
  const [clientError, setClientError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  function onPick(files: FileList | null) {
    const list = Array.from(files ?? []);
    setPicked(list);
    const big = list.find((f) => f.size > MAX_FILE_BYTES);
    if (big) setClientError(`„${big.name}” depășește 4 MB. / exceeds 4 MB.`);
    else if (list.reduce((s, f) => s + f.size, 0) > MAX_TOTAL_BYTES) setClientError("Total prea mare (max 4 MB). Încarcă pe rând. / Total too large, upload one at a time.");
    else setClientError("");
  }

  const field = "mt-1.5 block w-full rounded-lg border border-[#c9d1de] bg-white px-3 py-3 text-base text-[#0b1528] focus:border-[#2a62b6] focus:outline-none focus:ring-2 focus:ring-[#2a62b6]/30";

  return (
    <div>
      {state.status === "ok" ? (
        <div role="status" className="mb-4 rounded-xl border border-green-300 bg-green-50 p-4 text-green-900">
          <p className="font-semibold">Documente primite. Mulțumim! / Documents received. Thank you!</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">
            {state.received.map((r, i) => (
              <li key={i} className="break-all">
                {r.label}: {r.name}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {state.status === "demo" ? (
        <div role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Aceasta este o versiune demo: documentele nu se salvează. / Demo version: documents are not saved.
        </div>
      ) : null}
      {state.status === "error" ? (
        <div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {state.message}
        </div>
      ) : null}

      <form
        ref={formRef}
        action={(fd) => {
          if (clientError) return;
          action(fd);
          setPicked([]);
          formRef.current?.reset();
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="docType" className="text-sm font-semibold">
            Tip document / Document type
          </label>
          <select id="docType" name="docType" required defaultValue={defaultDocType} className={field}>
            {CARRIER_DOC_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.ro} / {t.en}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="files" className="text-sm font-semibold">
            Fișiere / Files
          </label>
          <input id="files" name="files" type="file" multiple required accept={ACCEPT} onChange={(e) => onPick(e.target.files)} aria-describedby="files-hint" className={`${field} file:mr-3 file:rounded-md file:border-0 file:bg-[#0b1528] file:px-3 file:py-2 file:text-sm file:font-medium file:text-white`} />
          <p id="files-hint" className="mt-1.5 text-xs text-[#5a6577]">
            PDF, JPG, PNG, WEBP, HEIC · max 4 MB / fișier (file). Poți fotografia documentul sau alege din galerie. / Take a photo or pick from your files.
          </p>
          {picked.length ? (
            <ul className="mt-2 space-y-0.5 text-sm text-[#344054]">
              {picked.map((f, i) => (
                <li key={i} className="break-all">
                  {f.name} <span className="text-[#5a6577]">({mb(f.size)})</span>
                </li>
              ))}
            </ul>
          ) : null}
          {clientError ? (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {clientError}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor="note" className="text-sm font-semibold">
            Notă (opțional) / Note (optional)
          </label>
          <textarea id="note" name="note" rows={2} maxLength={300} className={field} />
        </div>
        <button type="submit" disabled={pending || !!clientError} className="w-full rounded-lg bg-[#0b1528] px-4 py-3.5 text-base font-semibold text-white transition hover:bg-[#2a62b6] disabled:cursor-not-allowed disabled:opacity-60">
          {pending ? "Se încarcă… / Uploading…" : "Încarcă / Upload"}
        </button>
      </form>
    </div>
  );
}
