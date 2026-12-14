import { AxelWordmark } from "@/components/ui/Logo";

/* Print styles live next to the markup so the document looks the same in every admin theme (always light). */
const CSS = `
.a-doc.od{background:#fff;color:#111827;width:210mm;min-height:0;padding:0;margin:0 auto;font-size:8.6pt;line-height:1.35;font-family:Arial,Helvetica,sans-serif}
.od-page{position:relative;box-sizing:border-box;width:210mm;height:297mm;padding:9mm 11mm 8mm;display:flex;flex-direction:column;overflow:hidden;background:#fff}
.od-page + .od-page{border-top:1px dashed #cbd2dc}
.a-doc.od table{border-collapse:collapse;width:100%}
.a-doc.od th,.a-doc.od td{border:1px solid #9ca3af;padding:3px 6px;text-align:left;vertical-align:top;font-size:8.6pt;letter-spacing:0;text-transform:none}
.a-doc.od th{background:#e5e7eb;font-weight:700;text-transform:uppercase;font-size:8pt;letter-spacing:.04em}
.a-doc.od .od-gap{margin-top:3mm}
.od-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8mm}
.od-logo{width:52mm;color:#0b1528}
.od-logo small{display:flex;justify-content:space-between;margin-top:6px;font-size:6.2pt;font-weight:500;line-height:1;color:#374151}
.od-qr{width:34mm;text-align:center;font-size:7.2pt;line-height:1.25}
.od-qr .box{width:32mm;height:32mm;margin:0 auto 1.5mm}
.od-qr .box svg{display:block;width:100%;height:100%}
.od-qr a{color:#1d4ed8;text-decoration:underline}
.od-cols{display:grid;grid-template-columns:1fr 1fr;gap:2mm 8mm;margin-top:4mm}
.od-co b.n{display:block;font-size:10pt;margin-bottom:1px}
.od-co div{font-size:8.4pt}
.od-co .l{color:#4b5563}
.od-title{display:flex;align-items:center;justify-content:space-between;gap:4mm;margin-top:4mm}
.od-title .t{font-weight:700;font-size:10pt;letter-spacing:.02em}
.od-title .c{display:flex;gap:3mm}
.od-title .c span{border:1px solid #6b7280;padding:2px 10px;font-weight:700;font-size:10pt;min-width:22mm;text-align:center}
.od-red{color:#c81e1e;font-weight:700}
.od-foot{margin-top:auto;display:grid;grid-template-columns:1fr auto 1fr;gap:6mm;align-items:end;padding-top:4mm}
.od-sign{height:24mm;border:1px solid #9ca3af;margin-top:1.5mm;display:flex;padding:2px 6px;color:#9ca3af;font-size:7.5pt;box-sizing:border-box;align-items:flex-end}
.od-sign img{max-height:100%;max-width:100%;object-fit:contain;margin:auto}
.od-sign.st{border:0;height:auto;min-height:24mm;padding:0;justify-content:flex-start}
.od-sign.st img{width:32mm;max-width:none;max-height:none;height:auto;margin:0}
.od-pg{font-size:8pt;color:#374151;text-align:center}
.od-h{text-align:center;font-weight:700;font-size:10.5pt;margin:4mm 0 2.5mm;letter-spacing:.03em}
.od-terms{font-size:7.6pt;line-height:1.24;text-align:justify}
.od-terms .sh{font-weight:700;margin-top:1.8mm;font-size:8pt}
.od-terms .li{padding-left:3mm;text-indent:-3mm;margin-top:.7mm}
.od-terms .p{margin-top:.7mm}
@media screen and (max-width:860px){.a-doc.od{width:210mm;overflow-x:auto}}
@media print{
  .a-doc.od{width:210mm;margin:0;padding:0;box-shadow:none}
  .od-page{height:296.5mm;break-inside:avoid}
  .od-page + .od-page{border-top:0;break-before:page}
}
`;

/** Shared print styles of the AXEL documents (order, confirmation, invoice). Always light, whatever the admin theme. */
export function DocStyles({ extra }: { extra?: string }) {
  return <style dangerouslySetInnerHTML={{ __html: extra ? CSS + extra : CSS }} />;
}

/** Wordmark with the "SAFE TRANSPORTING" subline, fixed dark colour. */
export function DocLogo() {
  return (
    <div className="od-logo">
      <AxelWordmark className="h-auto w-full" title="AXEL" />
      <small>
        {"SAFE TRANSPORTING".split("").map((c, i) => (
          <span key={i}>{c === " " ? " " : c}</span>
        ))}
      </small>
    </div>
  );
}
