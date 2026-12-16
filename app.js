import { POPULAR_AREAS, QUESTIONS, IZAKAYA_STYLES } from "./data.js";

/**
 * Application State
 */
const state = {
  view: "start", // "start" | "quiz" | "deciding" | "result"
  area: "",
  stepIndex: 0,
  answers: {}, // { scene, food, drink, budget }
  rankedResults: [], // [{ style, score, percent }]
  activeRankIndex: 0,
  isRandomMode: false,
  decidingTimer: null,
};

/**
 * DOM Elements
 */
const els = {
  views: {
    start: document.getElementById("view-start"),
    quiz: document.getElementById("view-quiz"),
    deciding: document.getElementById("view-deciding"),
    result: document.getElementById("view-result"),
  },
  brandHomeBtn: document.getElementById("brand-home-btn"),
  headerResetBtn: document.getElementById("header-reset-btn"),

  // Start view
  startAreaInput: document.getElementById("start-area-input"),
  startAreaClear: document.getElementById("start-area-clear"),
  areaChips: document.getElementById("area-chips"),
  btnStartQuiz: document.getElementById("btn-start-quiz"),
  btnRandomPick: document.getElementById("btn-random-pick"),

  // Quiz view
  quizStepNum: document.getElementById("quiz-step-num"),
  btnQuizBack: document.getElementById("btn-quiz-back"),
  progressTrack: document.getElementById("progress-track"),
  questionPanel: document.getElementById("question-panel"),
  questionTitle: document.getElementById("question-title"),
  questionHint: document.getElementById("question-hint"),
  choicesGrid: document.getElementById("choices-grid"),
  answerTrail: document.getElementById("answer-trail"),

  // Deciding view
  decidingTitle: document.getElementById("deciding-title"),
  decidingSlot: document.getElementById("deciding-slot"),

  // Result view
  resultKicker: document.getElementById("result-kicker"),
  resultMatchScore: document.getElementById("result-match-score"),
  resultEmoji: document.getElementById("result-emoji"),
  resultTitle: document.getElementById("result-title"),
  resultSubtitle: document.getElementById("result-subtitle"),
  resultDescription: document.getElementById("result-description"),
  resultBudget: document.getElementById("result-budget"),
  resultDrink: document.getElementById("result-drink"),
  resultDishes: document.getElementById("result-dishes"),
  resultTip: document.getElementById("result-tip"),
  resultAreaInput: document.getElementById("result-area-input"),
  btnOpenMaps: document.getElementById("btn-open-maps"),
  btnOpenMapsLabel: document.getElementById("btn-open-maps-label"),
  btnOpenWeb: document.getElementById("btn-open-web"),
  btnCopyResult: document.getElementById("btn-copy-result"),
  runnersSection: document.getElementById("runners-section"),
  runnersGrid: document.getElementById("runners-grid"),
  btnRetryQuiz: document.getElementById("btn-retry-quiz"),
  btnRerollRandom: document.getElementById("btn-reroll-random"),

  toast: document.getElementById("toast"),
};

/**
 * View Switching
 */
function setView(viewName) {
  state.view = viewName;
  Object.entries(els.views).forEach(([key, node]) => {
    node.classList.toggle("is-active", key === viewName);
  });
  els.headerResetBtn.hidden = viewName === "start";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * Area Sync & Popular Chips
 */
function setArea(newArea) {
  state.area = newArea.trim();
  if (els.startAreaInput.value !== newArea) {
    els.startAreaInput.value = newArea;
  }
  if (els.resultAreaInput.value !== newArea) {
    els.resultAreaInput.value = newArea;
  }
  els.startAreaClear.hidden = state.area.length === 0;
  renderAreaChips();
  if (state.view === "result") {
    updateSearchLinks();
  }
}

function renderAreaChips() {
  els.areaChips.innerHTML = "";
  POPULAR_AREAS.forEach((areaName) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "area-chip" + (state.area === areaName ? " is-selected" : "");
    btn.textContent = areaName;
    btn.addEventListener("click", () => {
      setArea(state.area === areaName ? "" : areaName);
    });
    els.areaChips.appendChild(btn);
  });
}

/**
 * Quiz Flow
 */
function startQuiz() {
  clearDecidingTimer();
  state.stepIndex = 0;
  state.answers = {};
  state.isRandomMode = false;
  setView("quiz");
  renderQuestion();
}

function renderQuestion() {
  const q = QUESTIONS[state.stepIndex];
  els.quizStepNum.textContent = String(state.stepIndex + 1);
  els.questionTitle.textContent = q.title;
  els.questionHint.textContent = q.hint;

  // Progress bar segments
  const segs = els.progressTrack.querySelectorAll(".progress-seg");
  segs.forEach((seg, idx) => {
    seg.classList.toggle("is-done", idx < state.stepIndex);
    seg.classList.toggle("is-current", idx === state.stepIndex);
  });

  // Trigger clean panel re-animation
  els.questionPanel.style.animation = "none";
  void els.questionPanel.offsetWidth;
  els.questionPanel.style.animation = "";

  // Render 4 choice cards
  els.choicesGrid.innerHTML = "";
  q.choices.forEach((choice, idx) => {
    const card = document.createElement("button");
    card.type = "button";
    card.id = `choice-${q.id}-${choice.id}`;
    card.className =
      "choice-card" + (state.answers[q.id] === choice.id ? " is-picked" : "");
    card.setAttribute("role", "listitem");

    card.innerHTML = `
      <span class="choice-badge" aria-hidden="true">${choice.emoji}</span>
      <span class="choice-body">
        <span class="choice-label">${choice.label}</span>
        <span class="choice-desc">${choice.desc}</span>
      </span>
      <span class="choice-key" aria-hidden="true">${idx + 1}</span>
    `;

    card.addEventListener("click", () => handleChoiceSelect(q.id, choice.id, card));
    els.choicesGrid.appendChild(card);
  });

  renderAnswerTrail();
}

function renderAnswerTrail() {
  els.answerTrail.innerHTML = "";
  QUESTIONS.slice(0, state.stepIndex).forEach((q) => {
    const pickedId = state.answers[q.id];
    const picked = q.choices.find((c) => c.id === pickedId);
    if (!picked) return;
    const pill = document.createElement("span");
    pill.className = "trail-pill";
    pill.textContent = `${picked.emoji} ${picked.short}`;
    els.answerTrail.appendChild(pill);
  });
}

function handleChoiceSelect(questionId, choiceId, cardEl) {
  state.answers[questionId] = choiceId;
  cardEl.classList.add("is-picked");

  // Brief tactile highlight before advancing
  window.setTimeout(() => {
    if (state.stepIndex < QUESTIONS.length - 1) {
      state.stepIndex += 1;
      renderQuestion();
    } else {
      computeRankedResults();
      runDecidingAnimation(false);
    }
  }, 150);
}

function handleQuizBack() {
  if (state.stepIndex > 0) {
    state.stepIndex -= 1;
    renderQuestion();
  } else {
    setView("start");
  }
}

/**
 * Scoring Engine
 * Weights food (x1.35) and budget (x1.15) slightly higher so results feel spot-on.
 */
function computeRankedResults() {
  const weights = {
    scene: 1.0,
    food: 1.35,
    drink: 1.05,
    budget: 1.15,
  };

  const maxTheoretical = 6 * (weights.scene + weights.food + weights.drink + weights.budget);

  const scored = IZAKAYA_STYLES.map((style, index) => {
    let total = 0;
    Object.entries(weights).forEach(([axis, weight]) => {
      const answerVal = state.answers[axis];
      const raw = style.tags[axis]?.[answerVal] ?? 0;
      total += raw * weight;
    });

    // Normalize to an intuitive 72%–99% match score
    const ratio = total / maxTheoretical;
    const percent = Math.min(99, Math.max(70, Math.round(62 + ratio * 42)));
    return { style, score: total, percent, index };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  state.rankedResults = scored.slice(0, 3);
  state.activeRankIndex = 0;
}

/**
 * Random Mode
 */
function startRandomPick() {
  clearDecidingTimer();
  state.isRandomMode = true;
  const pool = [...IZAKAYA_STYLES];
  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  state.rankedResults = pool.slice(0, 3).map((style, idx) => ({
    style,
    score: 0,
    percent: idx === 0 ? 100 : 88 - idx * 4,
  }));
  state.activeRankIndex = 0;
  runDecidingAnimation(true);
}

/**
 * Short Drumroll / Slot Interstitial
 */
function clearDecidingTimer() {
  if (state.decidingTimer) {
    window.clearInterval(state.decidingTimer);
    state.decidingTimer = null;
  }
}

function runDecidingAnimation(isRandom) {
  setView("deciding");
  els.decidingTitle.textContent = isRandom
    ? "今夜の運命の一軒を抽選中…"
    : "4つの答えから今夜のベストを厳選中…";

  let ticks = 0;
  const maxTicks = 7;
  els.decidingSlot.textContent = IZAKAYA_STYLES[0].name;

  state.decidingTimer = window.setInterval(() => {
    ticks += 1;
    const randomStyle = IZAKAYA_STYLES[Math.floor(Math.random() * IZAKAYA_STYLES.length)];
    els.decidingSlot.textContent = `${randomStyle.emoji} ${randomStyle.name}`;

    if (ticks >= maxTicks) {
      clearDecidingTimer();
      renderResult();
      setView("result");
    }
  }, 105);
}

/**
 * Result Rendering
 */
function renderResult() {
  const current = state.rankedResults[state.activeRankIndex];
  if (!current) return;
  const { style, percent } = current;

  if (state.isRandomMode) {
    els.resultKicker.textContent =
      state.activeRankIndex === 0 ? "今夜の運まかせ決定！" : `別候補 #${state.activeRankIndex + 1}`;
    els.resultMatchScore.textContent =
      state.activeRankIndex === 0 ? "おまかせ厳選" : "こちらもおすすめ";
  } else {
    const rankLabels = ["今夜のベストマッチ", "次点のおすすめ（第2候補）", "気分転換に（第3候補）"];
    els.resultKicker.textContent = rankLabels[state.activeRankIndex] || "おすすめ";
    els.resultMatchScore.textContent = `マッチ度 ${percent}%`;
  }

  els.resultEmoji.textContent = style.emoji;
  els.resultTitle.textContent = style.name;
  els.resultSubtitle.textContent = style.subtitle;
  els.resultDescription.textContent = style.description;
  els.resultBudget.textContent = style.budget;
  els.resultDrink.textContent = style.firstDrink;
  els.resultTip.textContent = style.tip;

  els.resultDishes.innerHTML = "";
  style.dishes.forEach((dish) => {
    const li = document.createElement("li");
    li.className = "dish-tag";
    li.textContent = dish;
    els.resultDishes.appendChild(li);
  });

  els.resultAreaInput.value = state.area;
  updateSearchLinks();
  renderRunners();
}

function updateSearchLinks() {
  const current = state.rankedResults[state.activeRankIndex];
  if (!current) return;
  const { style } = current;

  const areaPrefix = state.area ? `${state.area} ` : "";
  const mapsQuery = `${areaPrefix}${style.mapQuery}`;
  const webQuery = `${areaPrefix}${style.webQuery} 食べログ`;

  els.btnOpenMaps.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`;
  els.btnOpenMapsLabel.textContent = state.area
    ? `「${state.area}」周辺をGoogleマップで探す`
    : "Googleマップでお店を探す";

  els.btnOpenWeb.href = `https://www.google.com/search?q=${encodeURIComponent(webQuery)}`;
}

function renderRunners() {
  els.runnersGrid.innerHTML = "";
  const others = state.rankedResults
    .map((item, idx) => ({ item, idx }))
    .filter(({ idx }) => idx !== state.activeRankIndex);

  others.forEach(({ item, idx }) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "runner-card";
    const rankText = idx === 0 ? "第1候補" : `第${idx + 1}候補`;
    const scoreText = state.isRandomMode ? "切替" : `${item.percent}%`;
    btn.innerHTML = `
      <div class="runner-rank">
        <span>${item.style.emoji} ${rankText}</span>
        <span>${scoreText}</span>
      </div>
      <div class="runner-name">${item.style.name}</div>
      <div class="runner-budget">予算目安：${item.style.budget}</div>
    `;
    btn.addEventListener("click", () => {
      state.activeRankIndex = idx;
      renderResult();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    els.runnersGrid.appendChild(btn);
  });
}

/**
 * Copy / Share Result
 */
async function copyResultToClipboard() {
  const current = state.rankedResults[state.activeRankIndex];
  if (!current) return;
  const { style } = current;
  const areaText = state.area ? `【エリア】${state.area}\n` : "";
  const shareUrl = window.location.href;
  const text = [
    `🏮 呑み決め結果：${style.emoji} ${style.name}`,
    areaText + `【予算目安】${style.budget}`,
    `【おすすめの一杯】${style.firstDrink}`,
    `【鉄板メニュー】${style.dishes.join(" / ")}`,
    `📍 Googleマップで探す: ${els.btnOpenMaps.href}`,
    `— 4択で決める「呑み決め」 ${shareUrl}`,
  ].join("\n");

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    showToast("結果をコピーしました！LINEなどに貼り付けできます");
  } catch {
    showToast("コピーに失敗しました");
  }
}

let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    els.toast.classList.remove("is-visible");
  }, 2600);
}

/**
 * Event Listeners & Keyboard Support
 */
function bindEvents() {
  els.brandHomeBtn.addEventListener("click", () => {
    clearDecidingTimer();
    setView("start");
  });

  els.headerResetBtn.addEventListener("click", () => {
    clearDecidingTimer();
    setView("start");
  });

  els.startAreaInput.addEventListener("input", (e) => {
    setArea(e.target.value);
  });

  els.startAreaClear.addEventListener("click", () => {
    setArea("");
    els.startAreaInput.focus();
  });

  els.resultAreaInput.addEventListener("input", (e) => {
    setArea(e.target.value);
  });

  els.btnStartQuiz.addEventListener("click", startQuiz);
  els.btnRandomPick.addEventListener("click", startRandomPick);
  els.btnQuizBack.addEventListener("click", handleQuizBack);
  els.btnCopyResult.addEventListener("click", copyResultToClipboard);
  els.btnRetryQuiz.addEventListener("click", startQuiz);
  els.btnRerollRandom.addEventListener("click", startRandomPick);

  // Keyboard shortcuts during quiz (1-4 to pick, Backspace to go back)
  document.addEventListener("keydown", (e) => {
    if (state.view !== "quiz") return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

    if (e.key >= "1" && e.key <= "4") {
      const idx = Number(e.key) - 1;
      const cards = els.choicesGrid.querySelectorAll(".choice-card");
      if (cards[idx]) {
        cards[idx].click();
      }
    } else if (e.key === "Backspace") {
      e.preventDefault();
      handleQuizBack();
    }
  });
}

// Initialize
renderAreaChips();
bindEvents();
