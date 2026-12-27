import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Pass --fill once to tick verified items and complete blank notes from docs/checklist-record.json.
// Later runs leave every existing tick and note alone, including the ones a person cleared.
const fill = process.argv.includes("--fill");
if (fill) process.argv.splice(process.argv.indexOf("--fill"), 1);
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
// Keep exported values as encoded textarea contents. Decoding and then using
// string replacement would corrupt HTML entities and special strings like "$&".
const evidence = new Map();
for (const [, id, value] of original.matchAll(/<textarea\b[^>]*\bdata-evidence="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) {
  if (evidence.has(id) || value.includes("<")) throw new Error(`Unexpected or duplicate manual field: ${id}`);
  evidence.set(id, value);
}
const fields = [
  ["date", "測試日期", "年／月／日"],
  ["environment", "測試環境", "環境、瀏覽器、裝置"],
  ["version", "測試版本", "實測版本或提交代碼"],
  ["steps", "操作步驟", "依實際操作順序填寫"],
  ["expected", "預期結果", "對照原始驗收條件填寫"],
  ["actual", "實際結果", "填寫畫面、資料變化或阻塞原因"],
  ["proof", "去識別證據", "僅填已遮蔽個資的截圖檔名或證據編號"],
  ["status", "人工驗收狀態", "NOT RUN、BLOCKED、FAIL、PENDING REVIEW、PASS 或 N/A"],
];
function record(id, title, instruction) {
  const criterion = rows.find((row) => row[1] === id);
  if (!criterion) throw new Error(`Missing manual criterion: ${id}`);
  return `<article><h3>${id}　${title}（矩陣狀態 ${criterion[2]}）</h3>
<p>${instruction}</p><div class="manual-fields">${fields.map(([name, label, hint]) => {
    const key = `${id.replace(" ", "-")}-${name}`;
    const value = evidence.get(key) ?? "";
    evidence.delete(key);
    return `<label class="form" for="${key}">${label}<textarea id="${key}" data-evidence="${key}" rows="1" placeholder="${hint}">${value}</textarea></label>`;
  }).join("")}</div></article>`;
}
const manual = `<div id="manual-evidence">
<h2>正式環境人工驗收紀錄</h2>
<p>請依<a href="group-buy/docs/manual-acceptance.md">人工驗收步驟</a>逐欄填寫。這些紀錄不會直接更改矩陣、通過率或核對進度。</p>
<p>本頁嘗試在此瀏覽器自動保存。關閉、移動或更新檔案前請按「另存填寫版」，以該檔案接續填寫。請勿記錄帳號、密碼、驗證碼、Cookie、權杖、管理連結或私人資料。</p>
${record("US-01 AC01", "Google 登入", "由本人在授權環境登入，確認「我的團購」、重整、登出與再次登入。首次登入可能建立帳號。")}
${record("US-03 AC01", "商品圖片", "先確認正式資料庫與 Storage 權限相容，取得試寫授權後再上傳、重整、換圖並發布。檢查舊圖已清理，訪客可看到新圖。")}
</div>`;
if (evidence.size) throw new Error("Unknown manual fields would be lost. Review the exported form before updating.");

const pending = rows.filter((row) => row[2] !== "PASS");
const chapterCount = (original.match(/<section id="p(?!29")\d+"/g) ?? []).length + 1;
// Plain-language overview. Story totals come from the matrix, status rows from section I of the report.
const stories = [...readFileSync("docs/user-story-v1.1.md", "utf8").matchAll(/^## (US-\d{2})  (.+)$/gm)].map((match) => [match[1], match[2].trim()]);
if (stories.length !== 13) throw new Error(`Expected 13 user stories, found ${stories.length}`);
const progress = [...(report.split(/^## /m).find((part) => part.startsWith("I. ")) ?? "").matchAll(/^\| ([^|]+) \| ([^|]+) \| ([^|]+) \|\r?$/gm)].slice(1).map((match) => match.slice(1));
if (!progress.length) throw new Error("Missing progress overview in section I");
const inline = (value) => escape(value).replace(/`([^`]+)`/g, "<code>$1</code>");
const overview = `<div id="progress-overview"><h2>目前完成了什麼</h2>
<table><thead><tr><th>項目</th><th>狀態</th><th>白話說明</th></tr></thead><tbody>${progress.map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>
<h2>13 個功能的完成度</h2>
<p>以下是測試環境的驗收結果，正式網站的狀態請看上表。</p>
<table><thead><tr><th>功能</th><th>通過</th><th>還缺</th></tr></thead><tbody>${stories.map(([id, title]) => {
    const own = rows.filter((row) => row[1].startsWith(`${id} `));
    const open = own.filter((row) => row[2] !== "PASS").map((row) => `${row[1].slice(6)} ${row[2]}`);
    return `<tr><td>${id}　${escape(title)}</td><td>${own.length - open.length}/${own.length}</td><td>${escape(open.join("、") || "無")}</td></tr>`;
  }).join("")}</tbody></table></div>`;
const section = `<section id="p29" class="p29">
<header><b>團購好朋友</b><span>${reportDate} 最新驗收</span></header><h1>本輪實作與驗收證據</h1>
${overview}
<p>功能分支 <code>copilot/acceptance-readiness-20261225</code>，版本 <a href="${repo}/commit/${commit}"><code>${commit}</code></a>。</p>
<p><a href="${repo}">GitHub Repository</a> · <a href="${repo}/issues">Issues #1～#13</a> · <a href="${prUrl}">PR${pr ? ` #${pr}` : ""}</a> · <a href="${runUrl}">Actions${run ? ` #${run}` : ""}</a></p>
<h2>實際測試成果</h2>
<p>Unit ${suite("Unit")}、Firestore Rules ${suite("Firestore Rules")}、Storage Rules ${suite("Storage Rules")}、Integration ${suite("Integration")}、Playwright ${suite("Playwright")}。Lint、strict TypeScript、production build 與 4 條本機 HTTP smoke 皆已驗證。</p>
<p><strong>AC 通過 ${accepted}/84（${(accepted / 84 * 100).toFixed(2)}%），完整涵蓋 ${complete}、部分 ${partial}、無涵蓋 ${uncovered}。</strong> 手動勾選另計。</p>
<ul>${pending.map(([, id, status]) => `<li>${escape(id)}　${escape(status)}</li>`).join("")}</ul>
<h2>重構與資安</h2>
<p>R3 共用商品驗證，歷史前測 488a50c、重構 2892f88。R4 核對原始 DOCX、84 條 AC、13 則 Issues 及文件。R2 拆分四個資料模組，R1 拆分管理頁表單、商品、CSV 與訂單區塊。查看<a href="group-buy/docs/refactor-decision.md">重構前後證據</a>。</p>
<p>請查閱<a href="group-buy/docs/dependency-audit.md">依賴稽核明細</a>，分別核對正式依賴與開發工具的警示及修補結果。</p>
<h2>現場 Demo 與待確認</h2>
<p>使用 Emulator 示範團長建立草稿、商品與 CSV、團員下單及修改、團長匯出與結單。<a href="group-buy/docs/demo-guide.md">30 步驟與三種時間版本</a>附逐項提示詞。</p>
<p>VS Code 已辨識 3 個 Agents 與 19 個 Skills（第 3 層）。第 4 層實際觸發與第 5 層輸出檢查仍待逐項操作。個人分工、貢獻、觀摩與真人審查由參與者記錄。</p>
<p>PR 四關依序查閱需求、測試品質、遠端 CI 與裁決。保留 Draft，<a href="group-buy/docs/current-acceptance.md">最新驗收報告</a>列出執行證據。</p>
${manual}
<h2>逐條 AC 最新結果</h2>
<table id="current-ac"><thead><tr><th>AC</th><th>驗收</th><th>覆蓋</th><th>證據與缺口</th></tr></thead><tbody>${rows.map((row) => `<tr data-ac-status="${escape(row[2])}"><td>${escape(row[1])}</td><td>${escape(row[2])}</td><td>${escape(row[3])}</td><td>${escape(row[4])}</td></tr>`).join("")}</tbody></table>
<footer><span>以本機實際測試和 GitHub 最新狀態為準。</span><b>${chapterCount} / ${chapterCount}</b></footer></section>`;

const style = `<style id="current-checklist-style">#acceptance-filters{display:grid;gap:.4rem;margin:.6rem 0}#acceptance-filters input,#acceptance-filters select{width:100%;font:inherit;padding:.35rem;border:1px solid #a9c4c7;border-radius:4px}#category-list{font-size:.8rem;max-height:180px;overflow:auto}#category-list div{margin:.2rem 0}section.filtered-out,tr.filtered-out{display:none!important}#current-ac td:first-child{width:16%;white-space:nowrap}#current-ac td:nth-child(2){width:14%}#current-ac td:nth-child(3){width:10%}#current-ac tr[data-ac-status="PASS"] td:nth-child(2){color:#006d68;font-weight:700}@media print{section.filtered-out{display:block!important}tr.filtered-out{display:table-row!important}#p29{min-height:0;height:auto;overflow:visible}#p29 footer{position:static}#p29 table{font-size:9pt}#p29 thead{display:table-header-group}}
#manual-evidence h3{color:var(--navy);margin:1.1em 0 .2em}
#manual-evidence article{border-top:1px solid var(--line);margin:.8em 0 1.2em}
.manual-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 1em}
.manual-fields .form:nth-child(n+4){grid-column:1/-1}
@media screen and (max-width:680px){.manual-fields{display:block}}
@media print{
  #manual-evidence,#manual-evidence+h2{break-before:page;padding-top:2em}
  #manual-evidence article{break-inside:avoid}
  #manual-evidence .manual-fields{display:block}
  #manual-evidence .form{margin-top:.3em;display:grid;grid-template-columns:9em minmax(0,1fr);align-items:baseline}
  #manual-evidence .paper{padding:.1em 0;min-height:1.9em}
}
</style>`;
const controls = `<script id="current-checklist-controls">
(() => {
  const checkboxList = Array.from(document.querySelectorAll('input[type=checkbox]'));
  const textareaList = Array.from(document.querySelectorAll('textarea'));
  const notes = textareaList.filter(area => !area.dataset.evidence);
  const records = textareaList.filter(area => area.dataset.evidence);
  const sections = Array.from(document.querySelectorAll('main section'));
  const key = 'group-buy-acceptance-v1:' + location.pathname;
  const panel = document.createElement('div');
  panel.id = 'acceptance-filters';
  panel.innerHTML = '<label>搜尋章節<input id="check-query" type="search" placeholder="關鍵字或 AC 編號"></label><label>人工核對篩選<select id="check-filter"><option value="all">全部章節</option><option value="checked">有已核對項目</option><option value="unchecked">有待核對項目</option></select></label><label>AC 狀態<select id="ac-filter"><option value="all">全部</option><option>PASS</option><option>NOT RUN</option><option>BLOCKED</option><option>FAIL</option><option>PENDING REVIEW</option><option>N/A</option></select></label><details><summary>各章節人工完成度</summary><div id="category-list"></div></details>';
  el('stats').after(panel);
  const saveLocal = () => {
    try {
      localStorage.setItem(key, JSON.stringify({
        checked: Object.fromEntries(checkboxList.map((box, index) => [box.id || 'index-' + index, box.checked])),
        notes: notes.map(area => area.value),
        evidence: Object.fromEntries(records.map(area => [area.dataset.evidence, area.value])),
        base: {
          checked: Object.fromEntries(checkboxList.map((box, index) => [box.id || 'index-' + index, box.defaultChecked])),
          notes: notes.map(area => area.defaultValue),
        },
      }));
    } catch { /* exported file remains available */ }
  };
  try {
    // Entries are saved under the file's path. After a move, use those saved for the same file name in the old folder.
    const fileName = location.pathname.slice(location.pathname.lastIndexOf('/'));
    const savedKey = localStorage.getItem(key) ? key : Object.keys(localStorage).find(item => item.startsWith('group-buy-acceptance-v1:') && item.endsWith(fileName));
    const saved = JSON.parse(localStorage.getItem(savedKey) || 'null');
    if (saved) {
      // Restore only what the person changed, so a newer file can show its own ticks and notes.
      // Data saved before "base" existed came from a file with nothing ticked or filled in.
      checkboxList.forEach((box, index) => { const id = box.id || 'index-' + index; const value = saved.checked?.[id]; if (typeof value === 'boolean' && value !== (saved.base?.checked?.[id] ?? false)) box.checked = value; });
      notes.forEach((area, i) => { const value = saved.notes?.[i]; if (typeof value === 'string' && value !== (saved.base?.notes?.[i] ?? '')) { area.value = value; sync(area); } });
      records.forEach(area => {
        const value = saved.evidence?.[area.dataset.evidence];
        if (typeof value === 'string') { area.value = value; sync(area); }
      });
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
    clone.querySelectorAll('textarea').forEach((area, i) => {
      // HTML parsing consumes the first newline immediately inside a textarea.
      const value = textareaList[i].value;
      area.textContent = value.startsWith('\\n') ? '\\n' + value : value;
      area.removeAttribute('style');
    });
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
updated = updated.replace("<body>", () => style + "<body>").replace("</body>", () => controls + "</body>");
if (fill) {
  const { checks, labels, notes } = JSON.parse(readFileSync("docs/checklist-record.json", "utf8"));
  const passed = rows.filter((row) => row[2] === "PASS").map((row) => row[1]);
  const passedStories = stories.map(([id]) => id).filter((id) => rows.every((row) => !row[1].startsWith(`${id} `) || row[2] === "PASS"));
  const wanted = new Set([...checks.map((id) => `id="${id}"`), ...[
    ...labels, ...passed.map((id) => `${id} 已驗收`), ...passedStories.map((id) => `${id} 已複驗`),
  ].map((label) => `aria-label="${label}"`)]);
  let ticked = 0;
  updated = updated.replace(/<input\b[^>]*type="checkbox"[^>]*>/g, (tag) => {
    if (![...wanted].some((key) => tag.includes(key))) return tag;
    ticked++;
    return /\schecked\b/.test(tag) ? tag : tag.replace(/>$/, " checked>");
  });
  if (ticked !== wanted.size) throw new Error(`Expected ${wanted.size} checklist items, matched ${ticked}`);
  let index = -1;
  let filled = 0;
  updated = updated.replace(/(<textarea\b(?![^>]*data-evidence)[^>]*>)([\s\S]*?)(<\/textarea>)/g, (whole, open, value, close) => {
    const note = notes[++index];
    if (!note || value.trim()) return whole;
    filled++;
    return `${open}【依證據代填，待本人複核】${escape(note)}${close}`;
  });
  if (index !== 39) throw new Error(`Expected 40 notes, found ${index + 1}`);
  console.log(`Ticked ${ticked} verified items and filled ${filled} blank notes`);
}
const originalCount = (original.match(/type="checkbox"/g) ?? []).length;
const updatedCount = (updated.match(/type="checkbox"/g) ?? []).length;
if (originalCount !== updatedCount || originalCount < 178) throw new Error(`Changed checkbox count ${originalCount}/${updatedCount}`);
if (original === updated) {
  console.log(`Already current: ${file}, ${accepted}/84 ACs, ${updatedCount} preserved checkboxes`);
} else {
  // Keep one rolling backup in the ignored reports folder, not beside the handbook.
  mkdirSync("reports", { recursive: true });
  const backup = resolve("reports/handbook-previous.html");
  copyFileSync(file, backup);
  if (readFileSync(file, "utf8") !== original || readFileSync(backup, "utf8") !== original) {
    throw new Error("Checklist changed during update or backup verification failed");
  }
  writeFileSync(file, updated, "utf8");
  console.log(`Updated ${file}: ${accepted}/84 ACs, ${updatedCount} preserved checkboxes; backup ${backup}`);
}
