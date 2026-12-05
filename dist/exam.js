"use strict";

window.InfermieriExam = (() => {
  const storageKey = "infermieri-lab-exam-v1";
  const questionCount = 30;
  const durationMinutes = 30;
  const initialized = new WeakSet();

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(text, className, action) {
    const node = element("button", text, className);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }

  function init({ bank, panel, onSubmit }) {
    if (initialized.has(panel)) return;
    initialized.add(panel);
    const questions = new Map(bank.map(question => [question.id, question]));
    let session = null;
    let lastSaved = null;
    let canPersist = true;
    let ticker;
    let clock;
    let storageNotice;

    function parse(raw) {
      if (!raw) return null;
      try {
        const saved = JSON.parse(raw);
        if (!Array.isArray(saved.ids) || saved.ids.length !== questionCount ||
            new Set(saved.ids).size !== questionCount || !saved.ids.every(id => questions.has(id)) ||
            !Number.isSafeInteger(saved.deadline) || saved.deadline <= 0 ||
            !Number.isInteger(saved.position) || saved.position < 0 || saved.position >= questionCount ||
            ![null, "submitted", "expired"].includes(saved.result) ||
            !saved.answers || typeof saved.answers !== "object" || Array.isArray(saved.answers)) return null;
        const valid = Object.entries(saved.answers).every(([id, choice]) =>
          saved.ids.includes(id) && Number.isInteger(choice) &&
          choice >= 0 && choice < questions.get(id).options.length);
        return valid ? saved : null;
      } catch {
        return null;
      }
    }

    function storageUnavailable() {
      canPersist = false;
      if (storageNotice) storageNotice.hidden = false;
    }

    function save() {
      if (!canPersist) return;
      try {
        lastSaved = JSON.stringify(session);
        localStorage.setItem(storageKey, lastSaved);
      } catch {
        storageUnavailable();
      }
    }

    function loadChanges() {
      if (!canPersist) return false;
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw === lastSaved) return false;
        lastSaved = raw;
        session = parse(raw);
        return true;
      } catch {
        storageUnavailable();
        return false;
      }
    }

    function finish(reason, focus) {
      if (!session || session.result) return;
      session.result = reason;
      save();
      render(focus);
      if (onSubmit) onSubmit({ ...session.answers });
    }

    function tick() {
      if (!session || session.result) return;
      const seconds = Math.ceil((session.deadline - Date.now()) / 1000);
      if (seconds <= 0) {
        if (loadChanges()) {
          render(false);
          return;
        }
        finish("expired", panel.contains(document.activeElement));
        return;
      }
      const minutes = Math.floor(seconds / 60);
      clock.textContent = minutes + ":" + String(seconds % 60).padStart(2, "0");
    }

    function active() {
      if (loadChanges()) {
        render(false);
        return false;
      }
      if (!session || session.result) return false;
      if (Date.now() >= session.deadline) {
        finish("expired", true);
        return false;
      }
      return true;
    }

    function start() {
      if (loadChanges()) {
        render(true);
        return;
      }
      if (session && !session.result) return;
      const pool = [...questions.keys()];
      if (pool.length < questionCount) return;
      for (let i = 0; i < questionCount; i++) {
        const j = i + Math.floor(Math.random() * (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      session = {
        ids: pool.slice(0, questionCount),
        position: 0,
        deadline: Date.now() + durationMinutes * 60_000,
        answers: {},
        result: null
      };
      save();
      render(true);
    }

    function goTo(position) {
      if (!active()) return;
      session.position = position;
      save();
      render(true);
    }

    function introduction(view) {
      const title = element("h2", "30 quesiti in 30 minuti");
      const startButton = button("Inizia la simulazione", "primary", start);
      startButton.disabled = questions.size < questionCount;
      view.append(title,
        element("p", "Le domande sono estratte a caso. Puoi rivedere le risposte fino alla consegna. Allo scadere del tempo la prova si chiude automaticamente."),
        startButton);
      if (startButton.disabled) view.append(element("p", "Servono almeno 30 quesiti per avviare la prova."));
      return title;
    }

    function running(view) {
      const { ids, position, answers } = session;
      const id = ids[position];
      const question = questions.get(id);
      const meta = element("div", "", "exam-meta");
      const time = element("span", "Tempo rimasto ", "exam-clock");
      clock = element("strong");
      clock.setAttribute("role", "timer");
      clock.setAttribute("aria-label", "Tempo rimasto");
      time.append(clock);
      const count = element("span", "", "exam-count");
      meta.append(time, count);
      const jumpLabel = element("label", "Vai alla domanda");
      const jump = element("select", "", "exam-jump");
      jumpLabel.append(jump);
      function jumpText(item, index) {
        return String(index + 1) + (Object.hasOwn(answers, item) ? " · risposta data" : " · senza risposta");
      }
      for (const [index, item] of ids.entries()) {
        jump.add(new Option(jumpText(item, index), String(index)));
      }
      jump.value = String(position);
      jump.addEventListener("change", () => goTo(Number(jump.value)));

      const title = element("h2", question.question);
      title.id = "exam-current-question";
      const options = element("div", "", "options exam-options");
      options.setAttribute("role", "group");
      options.setAttribute("aria-labelledby", title.id);
      const confirmBox = element("div", "", "exam-confirm");
      confirmBox.hidden = true;
      const choiceButtons = question.options.map((value, index) => {
        const choice = button("", "option", () => {
          if (!active()) return;
          answers[id] = index;
          save();
          updateChoice();
          confirmBox.hidden = true;
        });
        const letter = element("i", "ABCD"[index]);
        letter.setAttribute("aria-hidden", "true");
        choice.append(letter, element("span", value));
        options.append(choice);
        return choice;
      });

      function updateChoice() {
        choiceButtons.forEach((choice, index) => choice.setAttribute("aria-pressed", String(answers[id] === index)));
        count.textContent = "Risposte date " + Object.keys(answers).length + " su " + ids.length;
        jump.options[position].textContent = jumpText(id, position);
      }
      updateChoice();

      const navigation = element("div", "", "actions exam-nav");
      const previous = button("Indietro", "secondary", () => goTo(position - 1));
      const next = button("Avanti", "secondary", () => goTo(position + 1));
      previous.disabled = position === 0;
      next.disabled = position === ids.length - 1;
      navigation.append(previous, next);

      const submit = button("Consegna prova", "primary", () => {
        if (!active()) return;
        const skipped = ids.length - Object.keys(answers).length;
        if (!skipped) {
          finish("submitted", true);
          return;
        }
        const message = skipped === 1 ? "Resta una domanda senza risposta." : "Restano " + skipped + " domande senza risposta.";
        const prompt = element("p", message + " Vuoi consegnare la prova?");
        prompt.id = "exam-confirm-message";
        const cancel = button("Continua la prova", "secondary", () => {
          confirmBox.hidden = true;
          submit.focus();
        });
        const confirm = button("Conferma consegna", "primary", () => {
          if (active()) finish("submitted", true);
        });
        const actions = element("div", "", "actions");
        actions.append(cancel, confirm);
        confirmBox.setAttribute("role", "group");
        confirmBox.setAttribute("aria-labelledby", prompt.id);
        confirmBox.replaceChildren(prompt, actions);
        confirmBox.hidden = false;
        cancel.focus();
      });
      view.append(meta, jumpLabel, element("p", "Domanda " + (position + 1) + " di " + ids.length),
        title, options, navigation, submit, confirmBox);
      return title;
    }

    function results(view) {
      const { ids, answers } = session;
      const answered = Object.keys(answers).length;
      const correct = ids.filter(id => answers[id] === questions.get(id).correct).length;
      const title = element("h2", "Risultato della simulazione");
      view.append(title, element("p", session.result === "expired" ? "Tempo scaduto. Prova consegnata automaticamente." : "Prova consegnata."),
        element("p", "Risposte corrette " + correct + " su " + ids.length, "exam-result-label"),
        element("p", "Errate " + (answered - correct) + " · Senza risposta " + (ids.length - answered)),
        button("Ripeti la simulazione", "primary", start));

      const review = element("div", "", "exam-review");
      review.append(element("h3", "Correzione delle domande"));
      for (const [index, id] of ids.entries()) {
        const question = questions.get(id);
        const choice = answers[id];
        const status = choice === undefined ? "Senza risposta" : choice === question.correct ? "Corretta" : "Errata";
        const details = element("details", "", "exam-review-item");
        details.append(element("summary", (index + 1) + ". " + status + " · " + question.question));
        if (choice !== undefined && choice !== question.correct) {
          details.append(element("p", "Hai scelto «" + question.options[choice] + "»."));
        }
        details.append(element("p", "Risposta corretta «" + question.options[question.correct] + "»."),
          element("p", question.explain));
        const source = element("a", question.source);
        source.href = question.url;
        source.target = "_blank";
        source.rel = "noopener noreferrer";
        details.append(source);
        review.append(details);
      }
      view.append(review);
      return title;
    }

    function render(focus) {
      clearInterval(ticker);
      const view = element("div", "", !session ? "exam-intro" : session.result ? "exam-summary" : "exam-session");
      const title = !session ? introduction(view) : session.result ? results(view) : running(view);
      title.tabIndex = -1;
      storageNotice = element("p", "Il browser non può salvare questa prova. Tieni aperta la pagina fino alla consegna.");
      storageNotice.hidden = canPersist;
      view.append(storageNotice);
      panel.replaceChildren(view);
      if (focus) title.focus();
      if (session && !session.result) {
        ticker = setInterval(tick, 1000);
        tick();
      }
    }

    function resume() {
      if (loadChanges()) render(false);
      else tick();
    }
    loadChanges();
    render(false);
    window.addEventListener("storage", event => {
      if (event.key === storageKey || event.key === null) resume();
    });
    window.addEventListener("pageshow", resume);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) resume();
    });
  }

  return { init };
})();
