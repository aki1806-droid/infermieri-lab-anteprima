"use strict";

window.InfermieriStudio = (() => {
  const progressPrefix = "infermieri-lab-progress-v1:";
  const progress = new Map();
  const get = id => document.getElementById(id);
  let questions, byId, moduleGroups, openModule, searchIndex;

  function element(tag, text, className) {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function readAnswer(value) {
    if (typeof value !== "string" || !/^[0-3]$/.test(value)) return undefined;
    return Number(value);
  }

  function readProgress() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(progressPrefix)) continue;
        const id = key.slice(progressPrefix.length);
        const answer = readAnswer(localStorage.getItem(key));
        if (byId.has(id) && answer !== undefined) progress.set(id, answer);
      }
    } catch { /* Practice also works when storage is disabled. */ }
  }

  function recordAnswers(answers) {
    for (const [id, answer] of Object.entries(answers)) {
      if (!byId.has(id) || !Number.isInteger(answer) || answer < 0 || answer > 3) continue;
      progress.set(id, answer);
      try { localStorage.setItem(progressPrefix + id, String(answer)); } catch {}
    }
    if (!get("progressi").hidden) renderProgress();
  }

  function renderProgress() {
    const summary = get("progress-summary");
    const correct = [...progress].filter(([id, value]) => byId.get(id).correct === value).length;
    const metrics = [
      [progress.size.toLocaleString("it-IT", {useGrouping: "always"}), "Quesiti affrontati"],
      [String(correct), "Corretti all’ultimo tentativo"],
      [String(progress.size - correct), "Da ripassare"]
    ];
    summary.replaceChildren(...metrics.map(([value, name]) => {
      const card = element("div", undefined, "progress-stat");
      card.append(element("strong", value), element("span", name));
      return card;
    }));

    const modules = get("progress-modules");
    modules.replaceChildren(...[...moduleGroups].map(([name, group]) => {
      const attempted = group.filter(q => progress.has(q.id)).length;
      const right = group.filter(q => progress.get(q.id) === q.correct).length;
      const card = element("article", undefined, "module-progress");
      const title = element("h3", name);
      const bar = element("progress");
      bar.max = group.length;
      bar.value = attempted;
      bar.setAttribute("aria-label", name + ": quesiti affrontati");
      const counts = element("p", attempted + " su " + group.length + " affrontati · " + right + " corretti");
      const practice = element("button", "Allenati", "secondary");
      practice.type = "button";
      practice.setAttribute("aria-label", "Allenati nel modulo " + name);
      practice.onclick = () => { goToQuiz(); openModule(name); };
      card.append(title, bar, counts, practice);
      return card;
    }));
  }

  function normalize(value) {
    return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("it")
      .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }

  function initSearch(openQuestion) {
    const input = get("search-input"), status = get("search-status");
    const results = get("search-results"), more = get("search-more");
    let matches = [], shown = 0;
    const pageSize = 12;

    function showNext() {
      const end = Math.min(shown + pageSize, matches.length);
      for (const {q} of matches.slice(shown, end)) {
        const button = element("button", undefined, "search-result");
        button.type = "button";
        button.append(element("small", q.id.toUpperCase() + " · " + q.category + " · Lezione " + q.lesson),
          element("strong", q.question));
        button.onclick = () => { goToQuiz(); openQuestion(q.id); };
        results.append(button);
      }
      shown = end;
      more.hidden = shown >= matches.length;
      status.textContent = matches.length === 0 ? "Nessun quesito trovato. Prova un altro termine o un ID."
        : matches.length === 1 ? "1 quesito trovato." : matches.length + " quesiti trovati · " + shown + " visualizzati.";
    }

    function search() {
      results.replaceChildren();
      shown = 0;
      const query = normalize(input.value);
      if (!query) {
        matches = []; more.hidden = true;
        status.textContent = "Cerca tra " + questions.length.toLocaleString("it-IT", {useGrouping: "always"}) + " quesiti.";
        return;
      }
      const idMatch = /^(?:q\s*)?(\d{1,4})$/.exec(query);
      const id = idMatch && "q" + String(Number(idMatch[1])).padStart(3, "0");
      const terms = query.split(/\s+/);
      matches = searchIndex.filter(entry => entry.q.id === id || terms.every(term => entry.text.includes(term)));
      const exact = id ? matches.findIndex(entry => entry.q.id === id) : -1;
      if (exact > 0) matches.unshift(matches.splice(exact, 1)[0]);
      showNext();
    }
    input.addEventListener("input", search);
    more.addEventListener("click", () => {
      const firstNew = shown;
      showNext();
      results.children[firstNew]?.focus();
    });
    search();
  }

  function route(focus) {
    const anchor = location.hash.slice(1);
    const view = ["cerca", "esame", "progressi"].includes(anchor) ? anchor : "allenamento";
    for (const page of document.querySelectorAll("[data-page]")) page.hidden = page.id !== view;
    for (const link of document.querySelectorAll("[data-view]")) {
      if (link.dataset.view === view) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (view === "progressi") renderProgress();
    if (focus || anchor === "quiz") {
      const destination = anchor === "quiz" ? get("quiz")
        : get(view).querySelector("h1, h2") || get(view);
      if (focus) {
        if (!destination.hasAttribute("tabindex")) destination.tabIndex = -1;
        destination.focus({preventScroll: true});
      }
      if (anchor === "quiz") destination.scrollIntoView({block: "start"});
      else if (focus) window.scrollTo(0, 0);
    }
  }

  function goToQuiz() {
    if (location.hash !== "#quiz") {
      try { history.pushState(null, "", "#quiz"); }
      catch { location.hash = "quiz"; }
    }
    route(false);
  }

  function init(options) {
    questions = options.bank;
    byId = new Map(questions.map(q => [q.id, q]));
    moduleGroups = new Map();
    for (const q of questions) {
      if (!moduleGroups.has(q.category)) moduleGroups.set(q.category, []);
      moduleGroups.get(q.category).push(q);
    }
    openModule = options.openModule;
    searchIndex = questions.map(q => ({q, text: normalize([q.id, q.question, q.title, q.category, q.lesson, q.lessonTitle].join(" "))}));
    readProgress();
    const previous = Object.entries(options.initialAnswers || {}).filter(([id]) => !progress.has(id));
    recordAnswers(Object.fromEntries(previous));
    window.addEventListener("storage", event => {
      if (event.key === null) progress.clear();
      else if (event.key.startsWith(progressPrefix)) {
        const id = event.key.slice(progressPrefix.length), value = readAnswer(event.newValue);
        if (!byId.has(id)) return;
        if (value === undefined) progress.delete(id);
        else progress.set(id, value);
      } else return;
      if (!get("progressi").hidden) renderProgress();
    });
    initSearch(options.openQuestion);
    window.InfermieriExam.init({bank: questions, panel: get("exam-panel"), onSubmit: recordAnswers});
    window.addEventListener("hashchange", () => route(true));
    document.querySelector(".skip").addEventListener("click", event => {
      const current = document.querySelector("[data-page]:not([hidden])");
      if (!current) return;
      event.preventDefault();
      current.tabIndex = -1;
      current.focus();
    });
    route(false);
  }
  return {init, recordAnswers};
})();
