import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname, basename, extname, join } from "node:path";

const file = resolve(process.argv[2] ?? "../期末驗收_互動檢查表.html");
const commit = process.argv[3];
if (!/^[a-f0-9]{40}$/.test(commit ?? "")) throw new Error("Provide the verified full Git commit SHA");
const original = readFileSync(file, "utf8");
const matrix = readFileSync("docs/acceptance-matrix.md", "utf8");
const report = readFileSync("docs/current-acceptance.md", "utf8");
const pr = process.argv[4];
const run = process.argv[5];
if ((pr && !/^\d+$/.test(pr)) || (run && !/^\d+$/.test(run))) throw new Error("Expected numeric GitHub PR and Actions run IDs");
const repo = "https://github.com/louis4843894/Ai";
const prUrl = pr ? `${repo}/pull/${pr}` : `${repo}/pulls`;
const runUrl = run ? `${repo}/actions/runs/${run}` : `${repo}/actions`;
function suite(label) {
  const row = report.split(/\r?\n/).find((line) => line.startsWith(`| ${label} |`));
  if (!row) throw new Error(`Missing suite result: ${label}`);
  const cells = row.split("|").map((cell) => cell.trim());
  return `${cells[4]}/${cells[3]}`;
}
const rows = [...matrix.matchAll(/^\| (US-\d{2} AC\d{2}) \| (PASS|FAIL|BLOCKED|NOT RUN|PENDING REVIEW|N\/A) \| (完整|部分|無) \| (.+) \|$/gm)];
if (rows.length !== 84) throw new Error(`Expected 84 current evidence rows, found ${rows.length}`);
const escape = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const accepted = rows.filter((row) => row[2] === "PASS").length;
const complete = rows.filter((row) => row[3] === "完整").length;
const partial = rows.filter((row) => row[3] === "部分").length;
const uncovered = rows.filter((row) => row[3] === "無").length;
const reportDate = report.match(/^# (\d{4}-\d{2}-\d{2}) /m)?.[1];
if (!reportDate) throw new Error("Missing dated acceptance report");
const backup = join(dirname(file), `${basename(file, extname(file))}_${reportDate}_更新前.html`);
if (!existsSync(backup)) copyFileSync(file, backup);

const pending = rows.filter((row) => row[2] !== "PASS");
const chapterCount = (original.match(/<section id="p(?!29")\d+"/g) ?? []).length + 1;
const section = `<section id="p29" class="p29">
<header><b>團購好朋友</b><span>${reportDate} 最新驗收</span></header><h1>本輪實作與驗收證據</h1>
<p>功能分支 <code>copilot/acceptance-readiness-20261225</code>，版本 <a href="${repo}/commit/${commit}"><code>${commit}</code></a>。</p>
<p><a href="${repo}">GitHub Repository</a> · <a href="${repo}/issues">Issues #1～#13</a> · <a href="${prUrl}">PR${pr ? ` #${pr}` : ""}</a> · <a href="${runUrl}">Actions${run ? ` #${run}` : ""}</a></p>
<h2>實際測試成果</h2>
<p>Unit ${suite("Unit")}、Firestore Rules ${suite("Firestore Rules")}、Storage Rules ${suite("Storage Rules")}、Integration ${suite("Integration")}、Playwright ${suite("Playwright")}。Lint、strict TypeScript、production build 與 4 條本機 HTTP smoke 皆已驗證。</p>
<p><strong>AC 通過 ${accepted}/84（${(accepted / 84 * 100).toFixed(2)}%），完整涵蓋 ${complete}、部分 ${partial}、無涵蓋 ${uncovered}。</strong> 手動勾選另計。</p>
<ul>${pending.map(([, id, status]) => `<li>${escape(id)}　${escape(status)}</li>`).join("")}</ul>
<h2>重構與資安</h2>
<p>R3 共用商品驗證，歷史前測 488a50c、重構 2892f88。R4 核對原始 DOCX、84 條 AC、13 則 Issues 及文件。R2 拆分四個資料模組，R1 拆分管理頁表單、商品、CSV 與訂單區塊。查看<a href="group-buy/docs/refactor-decision.md">重構前後證據</a>。</p>
<p>完整依賴稽核 14 項，其中 1 項 high。正式依賴稽核 0 項。<a href="group-buy/docs/dependency-audit.md">稽核明細</a></p>
<h2>現場 Demo 與待確認</h2>
<p>使用 Emulator 示範團長建立草稿、商品與 CSV、團員下單及修改、團長匯出與結單。<a href="group-buy/docs/demo-guide.md">30 步驟與三種時間版本</a>包含 3 個 Agents、19 個 Skills 的 IDE 觸發提示。另有 <a href="group-buy/docs/manual-acceptance.md">正式 OAuth、圖片、截止驗收欄位</a>。VS Code 實際觸發、個人分工、貢獻、觀摩與真人審查由參與者記錄。</p>
<p>PR 四關依序查閱需求、測試品質、遠端 CI 與裁決。保留 Draft，<a href="group-buy/docs/current-acceptance.md">最新驗收報告</a>列出執行證據。</p>
<h2>逐條 AC 最新結果</h2>
<table id="current-ac"><thead><tr><th>AC</th><th>驗收</th><th>覆蓋</th><th>證據與缺口</th></tr></thead><tbody>${rows.map((row) => `<tr data-ac-status="${escape(row[2])}"><td>${escape(row[1])}</td><td>${escape(row[2])}</td><td>${escape(row[3])}</td><td>${escape(row[4])}</td></tr>`).join("")}</tbody></table>
<footer><span>以本機實際測試和 GitHub 最新狀態為準。</span><b>${chapterCount} / ${chapterCount}</b></footer></section>`;

const style = `<style id="current-checklist-style">#acceptance-filters{display:grid;gap:.4rem;margin:.6rem 0}#acceptance-filters input,#acceptance-filters select{width:100%;font:inherit;padding:.35rem;border:1px solid #a9c4c7;border-radius:4px}#category-list{font-size:.8rem;max-height:180px;overflow:auto}#category-list div{margin:.2rem 0}section.filtered-out,tr.filtered-out{display:none!important}#current-ac td:first-child{width:16%;white-space:nowrap}#current-ac td:nth-child(2){width:14%}#current-ac td:nth-child(3){width:10%}#current-ac tr[data-ac-status="PASS"] td:nth-child(2){color:#006d68;font-weight:700}@media print{section.filtered-out{display:block!important}tr.filtered-out{display:table-row!important}#p29{min-height:0;height:auto;overflow:visible}#p29 footer{position:static}#p29 table{font-size:9pt}#p29 thead{display:table-header-group}}</style>`;
const controls = `<script id="current-checklist-controls">
(() => {
  const checkboxList = Array.from(document.querySelectorAll('input[type=checkbox]'));
  const textareaList = Array.from(document.querySelectorAll('textarea'));
  const sections = Array.from(document.querySelectorAll('main section'));
  const key = 'group-buy-acceptance-v1:' + location.pathname;
  const panel = document.createElement('div');
  panel.id = 'acceptance-filters';
  panel.innerHTML = '<label>搜尋章節<input id="check-query" type="search" placeholder="關鍵字或 AC 編號"></label><label>人工核對篩選<select id="check-filter"><option value="all">全部章節</option><option value="checked">有已核對項目</option><option value="unchecked">有待核對項目</option></select></label><label>AC 狀態<select id="ac-filter"><option value="all">全部</option><option>PASS</option><option>NOT RUN</option><option>BLOCKED</option><option>FAIL</option><option>PENDING REVIEW</option><option>N/A</option></select></label><details><summary>各章節人工完成度</summary><div id="category-list"></div></details>';
  el('stats').after(panel);
  const saveLocal = () => {
    try { localStorage.setItem(key, JSON.stringify({ checked: Object.fromEntries(checkboxList.map((box, index) => [box.id || 'index-' + index, box.checked])), notes: textareaList.map(area => area.value) })); } catch { /* exported file remains available */ }
  };
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved) {
      checkboxList.forEach((box, index) => { const id = box.id || 'index-' + index; if (typeof saved.checked?.[id] === 'boolean') box.checked = saved.checked[id]; });
      textareaList.forEach((area, i) => { if (typeof saved.notes?.[i] === 'string') { area.value = saved.notes[i]; sync(area); } });
    }
  } catch { /* malformed local data leaves embedded records intact */ }
  const refresh = () => {
    count();
    const query = el('check-query').value.trim().toLowerCase();
    const manual = el('check-filter').value;
    const ac = el('ac-filter').value;
    const categories = el('category-list');
    categories.replaceChildren();
    sections.forEach(section => {
      const checks = Array.from(section.querySelectorAll('input[type=checkbox]'));
      const done = checks.filter(box => box.checked).length;
      const label = section.querySelector('h1')?.textContent || section.id;
      const item = document.createElement('div');
      item.textContent = label + ' ' + done + '/' + checks.length;
      categories.append(item);
      const statusMatch = manual === 'all' || (manual === 'checked' && done > 0) || (manual === 'unchecked' && done < checks.length) || section.id === 'p29';
      const textMatch = !query || section.textContent.toLowerCase().includes(query);
      section.classList.toggle('filtered-out', !statusMatch || !textMatch);
    });
    document.querySelectorAll('#current-ac tbody tr').forEach(row => row.classList.toggle('filtered-out', (ac !== 'all' && row.dataset.acStatus !== ac) || (query && !row.textContent.toLowerCase().includes(query))));
  };
  checkboxList.forEach(box => box.addEventListener('change', () => {saveLocal(); refresh();}));
  textareaList.forEach(area => area.addEventListener('input', saveLocal));
  ['check-query', 'check-filter', 'ac-filter'].forEach(id => el(id).addEventListener('input', refresh));
  const toc = el('toc');
  const seen = new Set();
  Array.from(toc.querySelectorAll('a')).forEach(link => { if (seen.has(link.hash)) link.remove(); else seen.add(link.hash); });
  if (!seen.has('#p29')) toc.insertAdjacentHTML('beforeend', '<a href="#p29"><span>${chapterCount}</span>最新實作與驗收</a>');
  el('jump').replaceChildren();
  Array.from(toc.querySelectorAll('a')).forEach(link => el('jump').add(new Option(link.innerText, link.hash)));
  el('save').onclick = () => {
    saveLocal();
    const clone = document.documentElement.cloneNode(true);
    clone.querySelectorAll('input[type=checkbox]').forEach((box, i) => box.toggleAttribute('checked', checkboxList[i].checked));
    clone.querySelectorAll('textarea').forEach((area, i) => {area.textContent = textareaList[i].value; area.removeAttribute('style');});
    clone.querySelectorAll('.paper,#jump option,#acceptance-filters').forEach(node => node.remove());
    clone.querySelectorAll('.filtered-out').forEach(node => node.classList.remove('filtered-out'));
    clone.querySelectorAll('#toc a[href="#p29"]').forEach(link => link.remove());
    clone.querySelectorAll('.copy').forEach(button => button.textContent = '複製指令');
    const url = URL.createObjectURL(new Blob(['<!DOCTYPE html>'+clone.outerHTML], {type:'text/html;charset=utf-8'}));
    const link = document.createElement('a'); link.href = url; link.download = '期末驗收紀錄_'+new Date().toISOString().slice(0,10)+'.html'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000); dirty = false;
  };
  refresh();
})();
</script>`;

let updated = original.replace(/<section id="p29"[\s\S]*?<\/section>/, "");
updated = updated.replace(/<style id="current-checklist-style">[\s\S]*?<\/style>/, "");
updated = updated.replace(/<script id="current-checklist-controls">[\s\S]*?<\/script>/, "");
const mainEnd = updated.lastIndexOf("</main>");
if (mainEnd < 0 || !updated.includes("<body>") || !updated.includes("</body>")) throw new Error("Unexpected checklist HTML structure");
updated = updated.slice(0, mainEnd) + section + updated.slice(mainEnd);
updated = updated.replace("<body>", style + "<body>").replace("</body>", controls + "</body>");
const originalCount = (original.match(/type="checkbox"/g) ?? []).length;
const updatedCount = (updated.match(/type="checkbox"/g) ?? []).length;
if (originalCount !== updatedCount || originalCount === 0) throw new Error(`Changed checkbox count ${originalCount}/${updatedCount}`);
writeFileSync(file, updated, "utf8");
console.log(`Updated ${file}: ${accepted}/84 ACs, ${updatedCount} preserved checkboxes; backup ${backup}`);
