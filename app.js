// Vajeyab loads its words from the Dari-Community/vajeyab-data repository.
// The deploy workflow builds that repo and copies dist/ into ./data/.
const DATA_URL = "data/vajeyab.json";
const PAGE_SIZE = 60;

const POS_LABELS = {
  noun: "اسم",
  "proper-noun": "نام خاص",
  verb: "فعل",
  adjective: "صفت",
  adverb: "قید",
  pronoun: "ضمیر",
  preposition: "حرف اضافه",
  postposition: "حرف اضافه",
  conjunction: "حرف ربط",
  interjection: "صوت",
  numeral: "عدد",
  particle: "ادات",
  phrase: "عبارت",
  determiner: "صفت اشاره",
  affix: "وند",
  prefix: "پیشوند",
  suffix: "پسوند",
};
const STATUS_LABELS = { draft: "پیش‌نویس", "in-review": "در بازبینی", reviewed: "بازبینی‌شده" };
const ALL = "همه";

const searchInput = document.querySelector("#searchInput");
const clearButton = document.querySelector("#clearSearch");
const wordGrid = document.querySelector("#wordGrid");
const resultCount = document.querySelector("#resultCount");
const totalWords = document.querySelector("#totalWords");
const filters = document.querySelector("#categoryFilters");

let dictionary = [];
let activeCategory = ALL;
let shown = PAGE_SIZE;

const faNum = (n) => Number(n).toLocaleString("fa-AF");
const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const normalize = (value = "") =>
  value
    .toLocaleLowerCase("fa")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u064B-\u0652\u0670]/g, "")
    .replace(/\u200c/g, " ")
    .trim();

function toItem(entry) {
  const dariDefs = entry.senses.map((s) => s.definition).filter(Boolean);
  const english = entry.senses.flatMap((s) => s.translations?.en ?? []);
  const example = entry.senses.flatMap((s) => s.examples ?? []).find((e) => e.text)?.text;
  const category = POS_LABELS[entry.partOfSpeech] ?? "دیگر";
  const item = {
    id: entry.id,
    word: entry.headword,
    category,
    meaning: dariDefs.join("؛ "),
    english: english.slice(0, 4).join("; "),
    pronunciation: entry.pronunciation?.dari ?? "",
    example,
    status: entry.status,
    rank: entry.frequencyRank ?? Infinity,
  };
  item.searchable = normalize([item.word, ...(entry.variants ?? []), item.meaning, english.join(" "), item.pronunciation, item.example ?? "", category].join(" "));
  return item;
}

function card(item, index) {
  const meaning = item.meaning
    ? `<p class="word-meaning">${escapeHtml(item.meaning)}</p>`
    : `<p class="word-meaning word-meaning-en" dir="ltr" lang="en">${escapeHtml(item.english)}</p>`;
  const english = item.meaning && item.english
    ? `<p class="word-english" dir="ltr" lang="en">${escapeHtml(item.english)}</p>` : "";
  const example = item.example ? `<div class="word-example"><b>نمونه</b> «${escapeHtml(item.example)}»</div>` : "";
  const pron = item.pronunciation ? `<span class="word-pron" dir="ltr" lang="fa-Latn">${escapeHtml(item.pronunciation)}</span>` : "";
  return `
    <article class="word-card" style="animation-delay:${Math.min(index * 45, 270)}ms">
      <div class="word-card-head">
        <h3 class="word-name">${escapeHtml(item.word)} ${pron}</h3>
        <span class="category-tag">${escapeHtml(item.category)}</span>
      </div>
      ${meaning}${english}${example}
      ${item.status !== "reviewed" ? `<span class="status-tag">${STATUS_LABELS[item.status] ?? ""}</span>` : ""}
    </article>`;
}

function renderFilters() {
  const counts = new Map();
  dictionary.forEach((d) => counts.set(d.category, (counts.get(d.category) ?? 0) + 1));
  const cats = [...counts].sort((a, b) => b[1] - a[1]);
  filters.innerHTML = [
    `<button class="filter-chip active" data-category="${ALL}" type="button">همهٔ واژه‌ها <span>${faNum(dictionary.length)}</span></button>`,
    ...cats.map(([c, n]) => `<button class="filter-chip" data-category="${escapeHtml(c)}" type="button">${escapeHtml(c)} <span>${faNum(n)}</span></button>`),
  ].join("");
}

function renderWordOfDay() {
  const pool = dictionary.filter((d) => d.meaning && d.example);
  if (!pool.length) return;
  const day = Math.floor(Date.now() / 86400000);
  const w = pool[day % pool.length];
  const set = (sel, text) => { const el = document.querySelector(sel); if (el) el.textContent = text; };
  set(".daily-word", w.word);
  set(".daily-meaning", w.meaning);
  set(".daily-glyph", w.word[0]);
  const ex = document.querySelector(".daily-example");
  if (ex) ex.innerHTML = `<span>در جمله</span> «${escapeHtml(w.example)}»`;
}

function renderWords() {
  const query = normalize(searchInput.value);
  document.body.classList.toggle("search-active", query.length > 0);
  clearButton.classList.toggle("visible", searchInput.value.length > 0);
  const visible = dictionary.filter(
    (item) => (activeCategory === ALL || item.category === activeCategory) && (!query || item.searchable.includes(query)),
  );
  if (query) {
    // exact and prefix matches first
    const score = (i) => (normalize(i.word) === query ? 0 : normalize(i.word).startsWith(query) ? 1 : 2);
    visible.sort((a, b) => score(a) - score(b) || a.rank - b.rank);
  }

  resultCount.innerHTML = `${faNum(visible.length)} واژه <span>یافت شد</span>`;
  if (!visible.length) {
    wordGrid.innerHTML = '<div class="empty-state">واژه‌ای پیدا نشد؛ شکل دیگری از آن را جست‌وجو کن.</div>';
    return;
  }
  const more = visible.length > shown
    ? `<button class="load-more" type="button" id="loadMore">نمایش واژه‌های بیشتر (${faNum(visible.length - shown)})</button>` : "";
  wordGrid.innerHTML = visible.slice(0, shown).map(card).join("") + more;
}

function resetPaging() { shown = PAGE_SIZE; }

function setCategory(category) {
  activeCategory = category;
  filters.querySelectorAll(".filter-chip").forEach((chip) => chip.classList.toggle("active", chip.dataset.category === category));
}

searchInput.addEventListener("input", () => { resetPaging(); renderWords(); });
clearButton.addEventListener("click", () => {
  searchInput.value = "";
  setCategory(ALL);
  resetPaging();
  renderWords();
  searchInput.focus();
});
filters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  setCategory(button.dataset.category);
  resetPaging();
  renderWords();
});
wordGrid.addEventListener("click", (event) => {
  if (!event.target.closest("#loadMore")) return;
  shown += PAGE_SIZE;
  renderWords();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
  if (event.key === "Escape" && document.activeElement === searchInput) {
    searchInput.value = "";
    setCategory(ALL);
    resetPaging();
    renderWords();
  }
});

async function init() {
  wordGrid.innerHTML = '<div class="empty-state">در حال بارگذاری واژه‌ها…</div>';
  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    dictionary = data.entries.map(toItem).sort((a, b) => a.rank - b.rank || a.word.localeCompare(b.word, "fa"));
    totalWords.textContent = faNum(dictionary.length);
    renderFilters();
    renderWordOfDay();
    renderWords();
  } catch (error) {
    console.error(error);
    wordGrid.innerHTML = '<div class="empty-state">بارگذاری واژه‌ها ممکن نشد. لطفاً صفحه را دوباره باز کنید.</div>';
  }
}

init();
