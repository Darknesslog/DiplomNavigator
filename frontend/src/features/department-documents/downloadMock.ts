import { useMocks } from "../../shared/api/mockMode";
import {
  documentKinds,
  eligibility,
  type DocumentKind,
  type DocumentRow,
} from "./model";
const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] ?? c,
  );
export function downloadMockDocument(kind: DocumentKind, rows: DocumentRow[]) {
  if (!useMocks)
    throw new Error("Серверное формирование документов не подключено");
  if (!rows.length || rows.some((r) => eligibility(r, kind)))
    throw new Error("Проверьте выбранных студентов");
  const title = documentKinds.find((t) => t.id === kind)!.title;
  const html = `<!doctype html><html lang="ru"><meta charset="utf-8"><title>${title}</title><style>body{font:16px Arial,sans-serif;margin:40px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #888;padding:10px;text-align:left}h1{font-size:24px}</style><h1>${title}</h1><p>Демонстрационный реестр — не официальный документ.</p><table><thead><tr><th>Студент</th><th>Группа</th><th>Тема ВКР</th><th>Руководитель</th></tr></thead><tbody>${rows.map((r) => `<tr>${[r.name, r.group, r.topic ?? "", r.supervisor ?? ""].map((v) => `<td>${escapeHtml(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></html>`;
  const url = URL.createObjectURL(
    new Blob([html], { type: "text/html;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `${kind}-draft.html`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
