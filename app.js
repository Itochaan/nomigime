import { POPULAR_AREAS, QUESTIONS, IZAKAYA_STYLES } from "./data.js";
import {
  encodeAnswers,
  formatMemberShareMessage,
  parsePastedVotes,
  computeGroupRankedResults,
  computeVoteBreakdown,
  loadGroupSession,
  saveGroupSession,
  clearGroupSession,
} from "./group.js";

const GROUP_COUNT_PRESETS = [4, 6, 8, 10];

/**
 * Application State
 */
const state = {
  view: "start", // "start" | "quiz" | "group" | "vote-intro" | "vote-done" | "relay-pass" | "deciding" | "result"
  area: "",
  stepIndex: 0,
  answers: {}, // { scene, food, drink, budget }
  rankedResults: [], // [{ style, score, percent }]
  activeRankIndex: 0,
  resultMode: "solo", // "solo" | "random" | "shared" | "group"
  quizPurpose: "solo", // "solo" | "member-vote" | "relay"
  decidingTimer: null,

  // Group session state (persisted to localStorage for host)
  group: {
    targetCount: 8,
    eventTitle: "",
    votes: [], // [{ id, name, code, answers }]
    relayCurrentName: "",
  },

  // Member invite vote state (?mode=vote)
  memberVote: {
    eventTitle: "",
    targetCount: 8,
    memberName: "",
    shareMessage: "",
  },
};

/**
 * DOM Elements
 */
const els = {
  views: {
    start: document.getElementById("view-start"),
    quiz: document.getElementById("view-quiz"),
    group: document.getElementById("view-group"),
    "vote-intro": document.getElementById("view-vote-intro"),
    "vote-done": document.getElementById("view-vote-done"),
    "relay-pass": document.getElementById("view-relay-pass"),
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
  btnOpenGroup: document.getElementById("btn-open-group"),
  btnOpenGroupLabel: document.getElementById("btn-open-group-label"),
  btnRandomPick: document.getElementById("btn-random-pick"),
  btnCopyAppUrl: document.getElementById("btn-copy-app-url"),

  // Quiz view
  quizModeBanner: document.getElementById("quiz-mode-banner"),
  quizModeBannerText: document.getElementById("quiz-mode-banner-text"),
  quizModeBannerSub: document.getElementById("quiz-mode-banner-sub"),
  quizStepNum: document.getElementById("quiz-step-num"),
  btnQuizBack: document.getElementById("btn-quiz-back"),
  progressTrack: document.getElementById("progress-track"),
  questionPanel: document.getElementById("question-panel"),
  questionTitle: document.getElementById("question-title"),
  questionHint: document.getElementById("question-hint"),
  choicesGrid: document.getElementById("choices-grid"),
  answerTrail: document.getElementById("answer-trail"),

  // Group board view
  btnTargetMinus: document.getElementById("btn-target-minus"),
  btnTargetPlus: document.getElementById("btn-target-plus"),
  groupTargetVal: document.getElementById("group-target-val"),
  groupCountPresets: document.getElementById("group-count-presets"),
  groupEventInput: document.getElementById("group-event-input"),
  groupAreaInput: document.getElementById("group-area-input"),
  tallyCurrentNum: document.getElementById("tally-current-num"),
  tallyTargetNum: document.getElementById("tally-target-num"),
  tallyStatusNote: document.getElementById("tally-status-note"),
  tallyBarInner: document.getElementById("tally-bar-inner"),
  votesList: document.getElementById("votes-list"),
  btnGroupDecide: document.getElementById("btn-group-decide"),
  btnGroupDecideLabel: document.getElementById("btn-group-decide-label"),
  btnStartRelay: document.getElementById("btn-start-relay"),
  btnStartRelayLabel: document.getElementById("btn-start-relay-label"),
  btnGroupClear: document.getElementById("btn-group-clear"),
  groupInviteUrlText: document.getElementById("group-invite-url-text"),
  btnCopyInviteUrl: document.getElementById("btn-copy-invite-url"),
  btnLineInvite: document.getElementById("btn-line-invite"),
  btnCopyInviteMsg: document.getElementById("btn-copy-invite-msg"),
  groupPasteInput: document.getElementById("group-paste-input"),
  btnImportVotes: document.getElementById("btn-import-votes"),

  // Member invite views
  voteIntroTitle: document.getElementById("vote-intro-title"),
  voteIntroDesc: document.getElementById("vote-intro-desc"),
  voteMemberName: document.getElementById("vote-member-name"),
  btnVoteBegin: document.getElementById("btn-vote-begin"),
  voteDoneCodeBox: document.getElementById("vote-done-code-box"),
  btnCopyVoteCode: document.getElementById("btn-copy-vote-code"),
  btnLineVoteReply: document.getElementById("btn-line-vote-reply"),
  voteDonePersonalNote: document.getElementById("vote-done-personal-note"),
  btnVoteRedo: document.getElementById("btn-vote-redo"),
  btnVoteGoHome: document.getElementById("btn-vote-go-home"),

  // Relay pass view
  relayPassKicker: document.getElementById("relay-pass-kicker"),
  relayPassTitle: document.getElementById("relay-pass-title"),
  relayPassDesc: document.getElementById("relay-pass-desc"),
  relayNextName: document.getElementById("relay-next-name"),
  btnRelayNextStart: document.getElementById("btn-relay-next-start"),
  btnRelayNextLabel: document.getElementById("btn-relay-next-label"),
  btnRelayBackBoard: document.getElementById("btn-relay-back-board"),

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
  shareUrlText: document.getElementById("share-url-text"),
  btnCopyLink: document.getElementById("btn-copy-link"),
  btnShareLine: document.getElementById("btn-share-line"),
  btnShareX: document.getElementById("btn-share-x"),
  btnCopyResult: document.getElementById("btn-copy-result"),
  groupBreakdownCard: document.getElementById("group-breakdown-card"),
  breakdownTitle: document.getElementById("breakdown-title"),
  breakdownMembers: document.getElementById("breakdown-members"),
  breakdownGrid: document.getElementById("breakdown-grid"),
  runnersSection: document.getElementById("runners-section"),
  runnersGrid: document.getElementById("runners-grid"),
  btnBackGroupBoard: document.getElementById("btn-back-group-board"),
  btnRetryQuiz: document.getElementById("btn-retry-quiz"),
  btnRerollRandom: document.getElementById("btn-reroll-random"),

  toast: document.getElementById("toast"),
};

/**
 * URL Helpers
 */
function getBaseUrl() {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  return url.toString();
}

function buildResultShareUrl(styleId) {
  const url = new URL(getBaseUrl());
  if (styleId) {
    url.searchParams.set("style", styleId);
  }
  if (state.area) {
    url.searchParams.set("area", state.area);
  }
  if (state.resultMode === "group" && state.group.votes.length > 0) {
    url.searchParams.set("n", String(state.group.votes.length));
    if (state.group.eventTitle) {
      url.searchParams.set("title", state.group.eventTitle);
    }
  }
  return url.toString();
}

function buildGroupInviteUrl() {
  const url = new URL(getBaseUrl());
  url.searchParams.set("mode", "vote");
  url.searchParams.set("n", String(state.group.targetCount));
  if (state.area) {
    url.searchParams.set("area", state.area);
  }
  if (state.group.eventTitle) {
    url.searchParams.set("title", state.group.eventTitle);
  }
  return url.toString();
}

function syncBrowserUrl(styleId = null) {
  try {
    const nextUrl = styleId ? buildResultShareUrl(styleId) : getBaseUrl();
    window.history.replaceState(null, "", nextUrl);
  } catch {
    // Ignore history API errors
  }
}

/**
 * Persist Group Session
 */
function persistGroup() {
  saveGroupSession({
    targetCount: state.group.targetCount,
    eventTitle: state.group.eventTitle,
    area: state.area,
    votes: state.group.votes,
  });
  updateStartGroupBadge();
}

function updateStartGroupBadge() {
  const count = state.group.votes.length;
  const target = state.group.targetCount;
  if (count > 0) {
    els.btnOpenGroupLabel.textContent = `みんなで集計（現在 ${count}/${target}人）`;
  } else {
    els.btnOpenGroupLabel.textContent = `みんなで集計（${target}人など）`;
  }
}

/**
 * View Switching
 */
function setView(viewName) {
  state.view = viewName;
  Object.entries(els.views).forEach(([key, node]) => {
    node.classList.toggle("is-active", key === viewName);
  });
  els.headerResetBtn.hidden = viewName === "start";
  if (viewName === "start") {
    syncBrowserUrl(null);
    updateStartGroupBadge();
  }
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
  if (els.groupAreaInput.value !== newArea) {
    els.groupAreaInput.value = newArea;
  }
  els.startAreaClear.hidden = state.area.length === 0;
  renderAreaChips();
  if (state.view === "result") {
    updateSearchAndShareLinks();
  }
  if (state.view === "group") {
    updateGroupInviteLinks();
    persistGroup();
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
 * Quiz Flow (Shared by Solo, Member Vote, and Relay modes)
 */
function startQuiz(purpose = "solo") {
  clearDecidingTimer();
  state.quizPurpose = purpose;
  state.stepIndex = 0;
  state.answers = {};
  if (purpose === "solo") {
    state.resultMode = "solo";
    syncBrowserUrl(null);
  }
  updateQuizModeBanner();
  setView("quiz");
  renderQuestion();
}

function updateQuizModeBanner() {
  if (state.quizPurpose === "relay") {
    const currentNum = state.group.votes.length + 1;
    const displayName = state.group.relayCurrentName || `${currentNum}人目`;
    els.quizModeBanner.hidden = false;
    els.quizModeBannerText.textContent = `👥 回し打ち入力：${displayName} の番`;
    els.quizModeBannerSub.textContent = `${currentNum} / ${state.group.targetCount}人`;
  } else if (state.quizPurpose === "member-vote") {
    const name = state.memberVote.memberName || "メンバー";
    const title = state.memberVote.eventTitle ? `「${state.memberVote.eventTitle}」` : "グループ呑み決め";
    els.quizModeBanner.hidden = false;
    els.quizModeBannerText.textContent = `🗳️ ${title}（${name}）`;
    els.quizModeBannerSub.textContent = "回答後にコード発行";
  } else {
    els.quizModeBanner.hidden = true;
  }
}

function renderQuestion() {
  const q = QUESTIONS[state.stepIndex];
  els.quizStepNum.textContent = String(state.stepIndex + 1);
  els.questionTitle.textContent = q.title;
  els.questionHint.textContent = q.hint;

  const segs = els.progressTrack.querySelectorAll(".progress-seg");
  segs.forEach((seg, idx) => {
    seg.classList.toggle("is-done", idx < state.stepIndex);
    seg.classList.toggle("is-current", idx === state.stepIndex);
  });

  els.questionPanel.style.animation = "none";
  void els.questionPanel.offsetWidth;
  els.questionPanel.style.animation = "";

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

  window.setTimeout(() => {
    if (state.stepIndex < QUESTIONS.length - 1) {
      state.stepIndex += 1;
      renderQuestion();
    } else {
      finishQuizByPurpose();
    }
  }, 150);
}

function finishQuizByPurpose() {
  if (state.quizPurpose === "member-vote") {
    showMemberVoteDone();
    return;
  }

  if (state.quizPurpose === "relay") {
    const nextIndex = state.group.votes.length + 1;
    const name = state.group.relayCurrentName.trim() || `${nextIndex}人目`;
    const code = encodeAnswers(state.answers);
    state.group.votes.push({
      id: `relay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      code,
      answers: { ...state.answers },
    });
    state.group.relayCurrentName = "";
    persistGroup();

    if (state.group.votes.length >= state.group.targetCount) {
      triggerGroupDecision();
    } else {
      showRelayPassScreen(name);
    }
    return;
  }

  // Solo mode
  state.resultMode = "solo";
  computeSoloRankedResults();
  runDecidingAnimation("solo");
}

function handleQuizBack() {
  if (state.stepIndex > 0) {
    state.stepIndex -= 1;
    renderQuestion();
  } else if (state.quizPurpose === "relay") {
    openGroupBoard();
  } else if (state.quizPurpose === "member-vote") {
    setView("vote-intro");
  } else {
    setView("start");
  }
}

/**
 * Solo Scoring Engine
 */
function computeSoloRankedResults(answersObj = state.answers) {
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
      const answerVal = answersObj[axis];
      const raw = style.tags[axis]?.[answerVal] ?? 0;
      total += raw * weight;
    });

    const ratio = total / maxTheoretical;
    const percent = Math.min(99, Math.max(70, Math.round(62 + ratio * 42)));
    return { style, score: total, percent, index };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  state.rankedResults = scored.slice(0, 3);
  state.activeRankIndex = 0;
  return state.rankedResults;
}

/**
 * Random Mode
 */
function startRandomPick() {
  clearDecidingTimer();
  state.resultMode = "random";
  const pool = [...IZAKAYA_STYLES];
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
  runDecidingAnimation("random");
}

/**
 * Group Tally Board Logic
 */
function openGroupBoard() {
  clearDecidingTimer();
  els.groupEventInput.value = state.group.eventTitle;
  els.groupAreaInput.value = state.area;
  renderGroupBoard();
  setView("group");
}

function setGroupTargetCount(newCount) {
  const clamped = Math.max(2, Math.min(20, Number(newCount) || 8));
  state.group.targetCount = clamped;
  persistGroup();
  renderGroupBoard();
}

function renderGroupCountPresets() {
  els.groupCountPresets.innerHTML = "";
  GROUP_COUNT_PRESETS.forEach((num) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "area-chip" + (state.group.targetCount === num ? " is-selected" : "");
    btn.textContent = `${num}人`;
    btn.addEventListener("click", () => setGroupTargetCount(num));
    els.groupCountPresets.appendChild(btn);
  });
}

function updateGroupInviteLinks() {
  const inviteUrl = buildGroupInviteUrl();
  els.groupInviteUrlText.textContent = inviteUrl;
  const titlePart = state.group.eventTitle ? `「${state.group.eventTitle}」` : "今夜の飲み会";
  const areaPart = state.area ? `（${state.area}周辺）` : "";
  const msg = `${titlePart}${areaPart}の居酒屋をみんなで決めよう！🍻\n4択に答えて出た回答コードをこのグループに返信してね（目標${state.group.targetCount}人）`;
  els.btnLineInvite.href = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(msg)}`;
}

function renderGroupBoard() {
  const count = state.group.votes.length;
  const target = state.group.targetCount;
  const remaining = Math.max(0, target - count);
  const pct = Math.min(100, Math.round((count / target) * 100));

  els.groupTargetVal.textContent = `${target}人`;
  renderGroupCountPresets();
  updateGroupInviteLinks();

  els.tallyCurrentNum.textContent = String(count);
  els.tallyTargetNum.textContent = String(target);
  els.tallyBarInner.style.width = `${pct}%`;
  els.tallyBarInner.classList.toggle("is-ready", count >= target);

  if (count >= target) {
    els.tallyStatusNote.textContent = `🎉 ${count}人揃いました！今すぐ選定できます`;
  } else if (count === 0) {
    els.tallyStatusNote.textContent = `あと ${remaining}人 で目標人数に到達します`;
  } else {
    els.tallyStatusNote.textContent = `あと ${remaining}人（今の${count}人でも選定OK）`;
  }

  // Render collected votes list
  els.votesList.innerHTML = "";
  if (count === 0) {
    const empty = document.createElement("div");
    empty.className = "votes-empty";
    empty.textContent = "まだ回答がありません。LINEでコードを集めるか、「この端末で順番に入力する」から始めましょう。";
    els.votesList.appendChild(empty);
  } else {
    state.group.votes.forEach((vote, idx) => {
      const tagsText = QUESTIONS.map((q) => {
        const picked = q.choices.find((c) => c.id === vote.answers[q.id]);
        return picked ? `${picked.emoji}${picked.short}` : "";
      })
        .filter(Boolean)
        .join(" / ");

      const row = document.createElement("div");
      row.className = "vote-item";
      row.innerHTML = `
        <div class="vote-item-main">
          <div class="vote-item-top">
            <span class="vote-item-name">${idx + 1}. ${escapeHtml(vote.name)}</span>
            <span class="vote-item-code">${vote.code}</span>
          </div>
          <div class="vote-item-tags">${escapeHtml(tagsText)}</div>
        </div>
        <button type="button" class="vote-remove-btn" aria-label="${escapeHtml(vote.name)}の回答を削除">×</button>
      `;
      row.querySelector(".vote-remove-btn").addEventListener("click", () => {
        state.group.votes = state.group.votes.filter((v) => v.id !== vote.id);
        persistGroup();
        renderGroupBoard();
        showToast(`${vote.name} の回答を削除しました`);
      });
      els.votesList.appendChild(row);
    });
  }

  // Decide button state
  els.btnGroupDecide.disabled = count === 0;
  if (count === 0) {
    els.btnGroupDecideLabel.textContent = `あと ${target}人 集まると居酒屋を選定できます`;
  } else if (count >= target) {
    els.btnGroupDecideLabel.textContent = `🎉 ${count}人全員の結果から居酒屋を選定する！`;
  } else {
    els.btnGroupDecideLabel.textContent = `今の ${count}人 の結果で居酒屋を選定する（目標${target}人）`;
  }

  // Relay button label
  const nextPerson = count + 1;
  els.btnStartRelayLabel.textContent =
    count >= target
      ? `さらに追加で1人入力する（${nextPerson}人目）`
      : `この端末で順番に入力する（${nextPerson}人目 / ${target}人）`;

  els.btnGroupClear.hidden = count === 0;
}

function handleImportVotes() {
  const raw = els.groupPasteInput.value;
  const parsed = parsePastedVotes(raw, state.group.votes.length);
  if (parsed.length === 0) {
    showToast("回答コード（NM:1234形式）が見つかりませんでした");
    return;
  }

  const prevCount = state.group.votes.length;
  state.group.votes.push(...parsed);
  els.groupPasteInput.value = "";
  persistGroup();
  renderGroupBoard();

  const newCount = state.group.votes.length;
  if (prevCount < state.group.targetCount && newCount >= state.group.targetCount) {
    showToast(`🎉 ${parsed.length}人分を取り込み、${newCount}人揃いました！居酒屋を選定します`);
    window.setTimeout(() => {
      triggerGroupDecision();
    }, 650);
  } else {
    showToast(`${parsed.length}人分の回答を取り込みました（合計 ${newCount}/${state.group.targetCount}人）`);
  }
}

function triggerGroupDecision() {
  if (state.group.votes.length === 0) {
    showToast("先にメンバーの回答を集めてください");
    return;
  }
  state.resultMode = "group";
  state.rankedResults = computeGroupRankedResults(state.group.votes);
  state.activeRankIndex = 0;
  runDecidingAnimation("group");
}

/**
 * Relay Pass Screen (Single-Device Turn-by-Turn)
 */
function showRelayPassScreen(justSavedName) {
  const count = state.group.votes.length;
  const target = state.group.targetCount;
  const nextNum = count + 1;
  const remain = Math.max(0, target - count);

  els.relayPassKicker.textContent = `✅ ${justSavedName} の回答を記録しました（現在 ${count} / ${target}人）`;
  els.relayPassTitle.textContent = `次は ${nextNum}人目 の番です`;
  els.relayPassDesc.textContent = `あと ${remain}人 入力すると、${target}人全員の希望から自動で居酒屋を選定します。前の人の選択内容は見えないのでそのまま端末をお渡しください。`;
  els.relayNextName.value = "";
  els.relayNextName.placeholder = `空欄なら「${nextNum}人目」として記録されます`;
  els.btnRelayNextLabel.textContent = `${nextNum}人目の4択をはじめる`;
  setView("relay-pass");
}

/**
 * Member Invite Flow (?mode=vote)
 */
function openMemberVoteIntro(params) {
  const eventTitle = (params.get("title") || "").trim();
  const targetCount = Math.max(2, Math.min(20, Number(params.get("n")) || 8));
  const area = (params.get("area") || "").trim();

  if (area) setArea(area);
  state.memberVote.eventTitle = eventTitle;
  state.memberVote.targetCount = targetCount;
  state.memberVote.memberName = "";

  const areaLabel = area ? `（${area}周辺）` : "";
  els.voteIntroTitle.textContent = eventTitle
    ? `「${eventTitle}」の居酒屋を決めよう！`
    : "今夜の居酒屋、あなたの希望を4択でどうぞ！";
  els.voteIntroDesc.textContent = `${targetCount}人分の希望を合算してベストな居酒屋を決めます${areaLabel}。4つの質問に答えると、LINEに貼るだけの短い回答コードが出ます。`;
  els.voteMemberName.value = "";
  setView("vote-intro");
}

function showMemberVoteDone() {
  const name = state.memberVote.memberName.trim() || "メンバー";
  const shareMessage = formatMemberShareMessage(
    name,
    state.answers,
    state.memberVote.eventTitle
  );
  state.memberVote.shareMessage = shareMessage;

  els.voteDoneCodeBox.textContent = shareMessage;
  els.btnLineVoteReply.href = `https://social-plugins.line.me/lineit/share?text=${encodeURIComponent(shareMessage)}`;

  // Reference: what this single person's answers matched
  const personalTop = computeSoloRankedResults(state.answers)[0];
  els.voteDonePersonalNote.textContent = personalTop
    ? `※ちなみにあなた個人の好みは「${personalTop.style.emoji} ${personalTop.style.name}」でした！`
    : "";

  setView("vote-done");
}

/**
 * Deciding / Drumroll Interstitial
 */
function clearDecidingTimer() {
  if (state.decidingTimer) {
    window.clearInterval(state.decidingTimer);
    state.decidingTimer = null;
  }
}

function runDecidingAnimation(mode) {
  setView("deciding");
  if (mode === "random") {
    els.decidingTitle.textContent = "今夜の運命の一軒を抽選中…";
  } else if (mode === "group") {
    els.decidingTitle.textContent = `${state.group.votes.length}人全員の希望からベストを厳選中…`;
  } else {
    els.decidingTitle.textContent = "4つの答えから今夜のベストを厳選中…";
  }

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

  if (state.resultMode === "group") {
    const count = state.group.votes.length;
    const titlePrefix = state.group.eventTitle ? `「${state.group.eventTitle}」` : "";
    const rankLabels = [
      `${titlePrefix}${count}人の合算ベストマッチ`,
      `${count}人の次点候補（第2候補）`,
      `${count}人の第3候補`,
    ];
    els.resultKicker.textContent = rankLabels[state.activeRankIndex] || `${count}人のおすすめ`;
    els.resultMatchScore.textContent = `全員満足度 ${percent}%`;
  } else if (state.resultMode === "shared") {
    const sharedN = Number(new URLSearchParams(window.location.search).get("n")) || 0;
    els.resultKicker.textContent =
      sharedN > 1 ? `${sharedN}人の投票で決まったおすすめ` : "シェアされた今夜のおすすめ";
    els.resultMatchScore.textContent = "共有リンクから表示";
  } else if (state.resultMode === "random") {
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

  // Show/hide group breakdown & back-to-board button
  const isGroup = state.resultMode === "group" && state.group.votes.length > 0;
  els.groupBreakdownCard.hidden = !isGroup;
  els.btnBackGroupBoard.hidden = !isGroup;
  if (isGroup) {
    renderGroupBreakdown();
  }

  els.btnRetryQuiz.textContent =
    state.resultMode === "shared"
      ? "自分も4択で診断してみる"
      : isGroup
        ? "1人で4択診断する"
        : "もう一度4択で選び直す";

  updateSearchAndShareLinks();
  renderRunners();
}

function renderGroupBreakdown() {
  const votes = state.group.votes;
  const breakdown = computeVoteBreakdown(votes);
  els.breakdownTitle.textContent = `👥 ${votes.length}人の希望内訳`;
  els.breakdownMembers.textContent = votes.map((v) => v.name).join("・");

  els.breakdownGrid.innerHTML = "";
  breakdown.forEach((axis) => {
    const block = document.createElement("div");
    const rowsHtml = axis.choices
      .map(
        (c) => `
        <div class="b-row${c.isTop ? " is-top" : ""}">
          <span class="b-label">${c.emoji} ${escapeHtml(c.short)}</span>
          <span class="b-track"><span class="b-fill" style="width:${c.percent}%"></span></span>
          <span class="b-count">${c.count}票</span>
        </div>
      `
      )
      .join("");

    block.innerHTML = `
      <h4 class="breakdown-axis-title">${escapeHtml(axis.shortTitle)}</h4>
      <div class="breakdown-bars">${rowsHtml}</div>
    `;
    els.breakdownGrid.appendChild(block);
  });
}

function updateSearchAndShareLinks() {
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

  const shareUrl = buildResultShareUrl(style.id);
  syncBrowserUrl(style.id);
  els.shareUrlText.textContent = shareUrl;

  const areaLabel = state.area ? `（${state.area}周辺）` : "";
  const headerText =
    state.resultMode === "group" && state.group.votes.length > 0
      ? `${state.group.votes.length}人の呑み決め結果が決定！🏮${areaLabel}`
      : `今夜の呑み決め結果🏮${areaLabel}`;
  const snsText = `${headerText}\n${style.emoji} ${style.name}\n予算目安：${style.budget}`;

  els.btnShareLine.href = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(snsText)}`;
  els.btnShareX.href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(snsText + "\n#呑み決め")}&url=${encodeURIComponent(shareUrl)}`;
}

function renderRunners() {
  els.runnersGrid.innerHTML = "";
  const others = state.rankedResults
    .map((item, idx) => ({ item, idx }))
    .filter(({ idx }) => idx !== state.activeRankIndex);

  els.runnersSection.hidden = others.length === 0;

  others.forEach(({ item, idx }) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "runner-card";
    const rankText = idx === 0 ? "第1候補" : `第${idx + 1}候補`;
    const scoreText =
      state.resultMode === "random" || state.resultMode === "shared"
        ? "切替"
        : `${item.percent}%`;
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
 * Clipboard & Utility Helpers
 */
function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function copyText(text, successMsg) {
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
    showToast(successMsg);
  } catch {
    showToast("コピーに失敗しました");
  }
}

function copyResultToClipboard() {
  const current = state.rankedResults[state.activeRankIndex];
  if (!current) return;
  const { style } = current;
  const shareUrl = buildResultShareUrl(style.id);
  const areaText = state.area ? `【エリア】${state.area}\n` : "";
  const titleLine =
    state.resultMode === "group" && state.group.votes.length > 0
      ? `🍻 ${state.group.votes.length}人の呑み決め結果：${style.emoji} ${style.name}`
      : `🏮 呑み決め結果：${style.emoji} ${style.name}`;

  const lines = [
    titleLine,
    areaText + `【予算目安】${style.budget}`,
    `【おすすめの一杯】${style.firstDrink}`,
    `【鉄板メニュー】${style.dishes.join(" / ")}`,
    `🔗 結果リンク: ${shareUrl}`,
    `📍 Googleマップ: ${els.btnOpenMaps.href}`,
  ];

  copyText(lines.join("\n"), "詳細テキストと共有リンクをコピーしました！");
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
 * Hydrate Saved Group Session & Query Params
 */
function hydrateInitialState() {
  const saved = loadGroupSession();
  if (saved) {
    state.group.targetCount = Math.max(2, Math.min(20, Number(saved.targetCount) || 8));
    state.group.eventTitle = saved.eventTitle || "";
    state.group.votes = saved.votes || [];
    if (saved.area) {
      setArea(saved.area);
    }
  }
  updateStartGroupBadge();

  const params = new URLSearchParams(window.location.search);
  if (params.get("mode") === "vote") {
    openMemberVoteIntro(params);
    return;
  }

  const areaParam = params.get("area");
  if (areaParam) {
    setArea(areaParam);
  }

  const styleId = params.get("style");
  if (!styleId) return;

  const matched = IZAKAYA_STYLES.find((s) => s.id === styleId);
  if (!matched) return;

  const others = IZAKAYA_STYLES.filter((s) => s.id !== matched.id).slice(0, 2);
  state.resultMode = "shared";
  state.rankedResults = [matched, ...others].map((style, idx) => ({
    style,
    score: 0,
    percent: idx === 0 ? 100 : 88 - idx * 4,
  }));
  state.activeRankIndex = 0;
  renderResult();
  setView("result");
}

/**
 * Event Listeners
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

  // Area sync
  els.startAreaInput.addEventListener("input", (e) => setArea(e.target.value));
  els.startAreaClear.addEventListener("click", () => {
    setArea("");
    els.startAreaInput.focus();
  });
  els.resultAreaInput.addEventListener("input", (e) => setArea(e.target.value));
  els.groupAreaInput.addEventListener("input", (e) => setArea(e.target.value));

  // Start view actions
  els.btnStartQuiz.addEventListener("click", () => startQuiz("solo"));
  els.btnOpenGroup.addEventListener("click", openGroupBoard);
  els.btnRandomPick.addEventListener("click", startRandomPick);
  els.btnCopyAppUrl.addEventListener("click", () => {
    copyText(getBaseUrl(), "「呑み決め」のURLをコピーしました！");
  });

  // Quiz back
  els.btnQuizBack.addEventListener("click", handleQuizBack);

  // Group board events
  els.btnTargetMinus.addEventListener("click", () =>
    setGroupTargetCount(state.group.targetCount - 1)
  );
  els.btnTargetPlus.addEventListener("click", () =>
    setGroupTargetCount(state.group.targetCount + 1)
  );
  els.groupEventInput.addEventListener("input", (e) => {
    state.group.eventTitle = e.target.value.trim();
    updateGroupInviteLinks();
    persistGroup();
  });
  els.btnCopyInviteUrl.addEventListener("click", () => {
    copyText(buildGroupInviteUrl(), "メンバー招待URLをコピーしました！");
  });
  els.btnCopyInviteMsg.addEventListener("click", () => {
    const inviteUrl = buildGroupInviteUrl();
    const titlePart = state.group.eventTitle ? `「${state.group.eventTitle}」` : "今夜の飲み会";
    const areaPart = state.area ? `（${state.area}周辺）` : "";
    const msg = `${titlePart}${areaPart}の居酒屋をみんなで決めよう！🍻\n4択に答えて出た回答コードをこのグループに返信してね（目標${state.group.targetCount}人）\n${inviteUrl}`;
    copyText(msg, "LINE用の招待メッセージとURLをコピーしました！");
  });
  els.btnImportVotes.addEventListener("click", handleImportVotes);
  els.btnGroupDecide.addEventListener("click", triggerGroupDecision);
  els.btnStartRelay.addEventListener("click", () => {
    state.group.relayCurrentName = "";
    startQuiz("relay");
  });
  els.btnGroupClear.addEventListener("click", () => {
    state.group.votes = [];
    clearGroupSession();
    persistGroup();
    renderGroupBoard();
    showToast("集めた回答をすべてリセットしました");
  });

  // Member invite events
  els.btnVoteBegin.addEventListener("click", () => {
    state.memberVote.memberName = els.voteMemberName.value.trim();
    startQuiz("member-vote");
  });
  els.btnCopyVoteCode.addEventListener("click", () => {
    copyText(state.memberVote.shareMessage, "回答コードをコピーしました！LINEに貼り付けて送信してください");
  });
  els.btnVoteRedo.addEventListener("click", () => startQuiz("member-vote"));
  els.btnVoteGoHome.addEventListener("click", () => setView("start"));

  // Relay pass events
  els.btnRelayNextStart.addEventListener("click", () => {
    state.group.relayCurrentName = els.relayNextName.value.trim();
    startQuiz("relay");
  });
  els.btnRelayBackBoard.addEventListener("click", openGroupBoard);

  // Result view events
  els.btnCopyLink.addEventListener("click", () => {
    const current = state.rankedResults[state.activeRankIndex];
    if (!current) return;
    copyText(buildResultShareUrl(current.style.id), "結果の専用URLをコピーしました！");
  });
  els.btnCopyResult.addEventListener("click", copyResultToClipboard);
  els.btnBackGroupBoard.addEventListener("click", openGroupBoard);
  els.btnRetryQuiz.addEventListener("click", () => startQuiz("solo"));
  els.btnRerollRandom.addEventListener("click", startRandomPick);

  // Keyboard shortcuts during quiz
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
hydrateInitialState();
