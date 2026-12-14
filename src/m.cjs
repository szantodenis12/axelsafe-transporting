const fs=require("fs");const p="app/admin/(crm)/setari/page.tsx";let s=fs.readFileSync(p,"utf8");
s=s.replace('import { tms } from "@/lib/tms/store";','import { getStampSrc } from "@/lib/tms/stamp";\nimport { tms } from "@/lib/tms/store";');
s=s.replace("  const c = await getCompany(store);","  const c = await getCompany(store);\n  const stampSrc = await getStampSrc(store);");
s=s.replace('<Field label="Ștampilă" name="stamp">','<Field label="Ștampila și semnătura folosite pe comenzi și facturi" name="stamp">');
const a=s.indexOf("            {c.stampPath ? (");const b=s.indexOf("            ) : null}\n",a)+"            ) : null}\n".length;
s=s.slice(0,a)+`            {stampSrc ? (
              <div className="mt-3 flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={stampSrc} alt="Ștampila și semnătura curente" className="max-h-24 max-w-[220px] rounded-lg border border-line bg-white object-contain p-2" />
                {c.stampPath ? (
                  <label className="flex items-center gap-2 text-[0.8125rem] text-ink-2">
                    <input type="checkbox" name="stampRemove" className="a-check" /> Șterge ștampila încărcată
                  </label>
                ) : (
                  <span className="text-[0.8125rem] text-ink-3">Imaginea implicită a platformei. Încărcarea unui fișier o înlocuiește.</span>
                )}
              </div>
            ) : null}
`+s.slice(b);
fs.writeFileSync(p,s);
