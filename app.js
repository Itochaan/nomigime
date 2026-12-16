import { POPULAR_AREAS, QUESTIONS, IZAKAYA_STYLES } from "./data.js";
import {
  encodeAnswers,
  computeGroupRankedResults,
  computeVoteBreakdown,
  loadGroupSession,
  saveGroupSession,
  clearGroupSession,
} from "./group.js";
import {
  generateRoomId,
  sanitizeRoomId,
  getOrCreateVoterId,
  generateProxyVoterId,
  publishRoomVote,
  createRoomSubscriber,
} from "./room.js";

const GROUP_COUNT_PRESETS = [4, 6, 8, 10];
const LAST_ROOM_STORAGE_KEY = "nomigime_last_room_v1";

/**
 * Application State
 */
const state = {
  view: "start", // "start" | "quiz" | "group" | "room" | "relay-pass" | "deciding" | "result"
  area: "",
  stepIndex: 0,
  answers: {},
  rankedResults: [],
  activeRankIndex: 0,
  resultMode: "solo", // "solo" | "random" | "shared" | "group-offline" | "room"
  quizPurpose: "solo", // "solo" | "relay" | "room-vote" | "room-proxy"
  decidingTimer: null,

  // Offline / Group creator settings
  group: {
    targetCount: 8,
    eventTitle: "",
    votes: [],
    relayCurrentName: "",
  },

  // Online Live Room state
  room: {
    id: "",
    targetCount: 8,
    eventTitle: "",
    votes: [],
    myVoterId: "",
    pendingVoterId: "",
    pendingName: "",
    subscriber: null,
    autoTriggered: false,
    connectionStatus: "connecting",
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
    room: document.getElementById("view-room"),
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

  // Group creator view
  btnTargetMinus: document.getElementById("btn-target-minus"),
  btnTargetPlus: document.getElementById("btn-target-plus"),
  groupTargetVal: document.getElementById("group-target-val"),
  groupCountPresets: document.getElementById("group-count-presets"),
  groupEventInput: document.getElementById("group-event-input"),
  groupAreaInput: document.getElementById("group-area-input"),
  btnCreateLiveRoom: document.getElementById("btn-create-live-room"),
  btnReopenLastRoom: document.getElementById("btn-reopen-last-room"),
  btnReopenLastRoomLabel: document.getElementById("btn-reopen-last-room-label"),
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

  // Live room view
  roomLiveBadge: document.getElementById("room-live-badge"),
  roomLiveBadgeText: document.getElementById("room-live-badge-text"),
  btnRoomRefresh: document.getElementById("btn-room-refresh"),
  roomTitle: document.getElementById("room-title"),
  roomSubtitle: document.getElementById("room-subtitle"),
  roomCurrentNum: document.getElementById("room-current-num"),
  roomTargetNum: document.getElementById("room-target-num"),
  roomStatusNote: document.getElementById("room-status-note"),
  roomBarInner: document.getElementById("room-bar-inner"),
  roomMembersChips: document.getElementById("room-members-chips"),
  btnRoomShowResult: document.getElementById("btn-room-show-result"),
  btnRoomShowResultLabel: document.getElementById("btn-room-show-result-label"),
  roomVoteCardTitle: document.getElementById("room-vote-card-title"),
  roomNotVotedPanel: document.getElementById("room-not-voted-panel"),
  roomMyName: document.getElementById("room-my-name"),
  btnRoomVoteStart: document.getElementById("btn-room-vote-start"),
  roomAlreadyVotedPanel: document.getElementById("room-already-voted-panel"),
  roomVotedSummary: document.getElementById("room-voted-summary"),
  btnRoomRevote: document.getElementById("btn-room-revote"),
  btnRoomProxyVote: document.getElementById("btn-room-proxy-vote"),
  roomShareUrlText: document.getElementById("room-share-url-text"),
  btnCopyRoomUrl: document.getElementById("btn-copy-room-url"),
  btnRoomLineShare: document.getElementById("btn-room-line-share"),
  btnCopyRoomMsg: document.getElementById("btn-copy-room-msg"),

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

function getLocalRelayParam() {
  const isLocal =
    window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
  if (!isLocal) return "";
  return new URLSearchParams(window.location.search).get("relay") || "";
}

function buildRoomShareUrl() {
  const url = new URL(getBaseUrl());
  url.searchParams.set("room", state.room.id);
  url.searchParams.set("n", String(state.room.targetCount));
  if (state.area) {
    url.searchParams.set("area", state.area);
  }
  if (state.room.eventTitle) {
    url.searchParams.set("title", state.room.eventTitle);
  }
  const relay = getLocalRelayParam();
  if (relay) {
    url.searchParams.set("relay", relay);
  }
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
  const activeVotes = getActiveGroupVotes();
  if ((state.resultMode === "room" || state.resultMode === "group-offline") && activeVotes.length > 0) {
    url.searchParams.set("n", String(activeVotes.length));
    const title = state.resultMode === "room" ? state.room.eventTitle : state.group.eventTitle;
    if (title) url.searchParams.set("title", title);
  }
  return url.toString();
}

function syncBrowserUrlTo(nextUrl) {
  try {
    window.history.replaceState(null, "", nextUrl);
  } catch {
    // Ignore history API errors
  }
}

function getActiveGroupVotes() {
  return state.resultMode === "room" ? state.room.votes : state.group.votes;
}

/**
 * Storage Helpers
 */
function saveLastRoom(roomMeta) {
  try {
    window.localStorage.setItem(LAST_ROOM_STORAGE_KEY, JSON.stringify(roomMeta));
  } catch {
    // ignore
  }
}

function loadLastRoom() {
  try {
    const raw = window.localStorage.getItem(LAST_ROOM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function persistOfflineGroup() {
  saveGroupSession({
    targetCount: state.group.targetCount,
    eventTitle: state.group.eventTitle,
    area: state.area,
    votes: state.group.votes,
  });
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
    closeRoomSubscription();
    const relay = getLocalRelayParam();
    const base = new URL(getBaseUrl());
    if (relay) base.searchParams.set("relay", relay);
    syncBrowserUrlTo(base.toString());
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * Area Sync & Popular Chips
 */
function setArea(newArea) {
  state.area = newArea.trim();
  if (els.startAreaInput.value !== newArea) els.startAreaInput.value = newArea;
  if (els.resultAreaInput.value !== newArea) els.resultAreaInput.value = newArea;
  if (els.groupAreaInput.value !== newArea) els.groupAreaInput.value = newArea;
  els.startAreaClear.hidden = state.area.length === 0;
  renderAreaChips();
  if (state.view === "result") {
    updateSearchAndShareLinks();
  }
  if (state.view === "group") {
    persistOfflineGroup();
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
 * Quiz Flow (Solo / Offline Relay / Online Room Vote)
 */
function startQuiz(purpose = "solo") {
  clearDecidingTimer();
  state.quizPurpose = purpose;
  state.stepIndex = 0;
  state.answers = {};
  if (purpose === "solo") {
    state.resultMode = "solo";
  }
  updateQuizModeBanner();
  setView("quiz");
  renderQuestion();
}

function updateQuizModeBanner() {
  if (state.quizPurpose === "room-vote" || state.quizPurpose === "room-proxy") {
    const label =
      state.quizPurpose === "room-proxy"
        ? `代理入力（${state.room.pendingName || "メンバー"}）`
        : `${state.room.pendingName || "あなた"} の回答`;
    els.quizModeBanner.hidden = false;
    els.quizModeBannerText.textContent = `🟢 ルーム回答：${label}`;
    els.quizModeBannerSub.textContent = `目標 ${state.room.targetCount}人`;
  } else if (state.quizPurpose === "relay") {
    const currentNum = state.group.votes.length + 1;
    const displayName = state.group.relayCurrentName || `${currentNum}人目`;
    els.quizModeBanner.hidden = false;
    els.quizModeBannerText.textContent = `👥 回し打ち入力：${displayName} の番`;
    els.quizModeBannerSub.textContent = `${currentNum} / ${state.group.targetCount}人`;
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

async function finishQuizByPurpose() {
  if (state.quizPurpose === "room-vote" || state.quizPurpose === "room-proxy") {
    await submitRoomVoteFromQuiz();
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
    persistOfflineGroup();

    if (state.group.votes.length >= state.group.targetCount) {
      triggerOfflineGroupDecision();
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
  } else if (state.quizPurpose === "room-vote" || state.quizPurpose === "room-proxy") {
    setView("room");
  } else if (state.quizPurpose === "relay") {
    openGroupCreator();
  } else {
    setView("start");
  }
}

/**
 * Online Live Room Logic (Site-Contained Real-Time Aggregation)
 */
function closeRoomSubscription() {
  if (state.room.subscriber) {
    state.room.subscriber.close();
    state.room.subscriber = null;
  }
}

function createAndEnterLiveRoom() {
  const roomId = generateRoomId();
  enterLiveRoom({
    id: roomId,
    targetCount: state.group.targetCount,
    eventTitle: state.group.eventTitle,
    area: state.area,
  });
  showToast("オンライン集計ルームを作成しました！URLをLINEに共有してください");
}

function enterLiveRoom({ id, targetCount, eventTitle, area }) {
  closeRoomSubscription();
  clearDecidingTimer();

  const cleanId = sanitizeRoomId(id) || generateRoomId();
  const cleanTarget = Math.max(2, Math.min(20, Number(targetCount) || 8));
  const cleanTitle = String(eventTitle || "").trim();
  const cleanArea = String(area || "").trim();

  if (cleanArea) {
    setArea(cleanArea);
  }

  state.room.id = cleanId;
  state.room.targetCount = cleanTarget;
  state.room.eventTitle = cleanTitle;
  state.room.votes = [];
  state.room.myVoterId = getOrCreateVoterId(cleanId);
  state.room.autoTriggered = false;
  state.room.connectionStatus = "connecting";

  saveLastRoom({
    id: cleanId,
    targetCount: cleanTarget,
    eventTitle: cleanTitle,
    area: state.area,
    savedAt: Date.now(),
  });

  syncBrowserUrlTo(buildRoomShareUrl());
  renderLiveRoom();
  setView("room");

  state.room.subscriber = createRoomSubscriber(cleanId, {
    onVotesChange: handleRoomVotesUpdated,
    onStatusChange: (status) => {
      state.room.connectionStatus = status;
      updateRoomConnectionBadge();
    },
  });
}

function handleRoomVotesUpdated(votes) {
  const prevCount = state.room.votes.length;
  state.room.votes = votes;

  if (state.view === "room") {
    renderLiveRoom();
  } else if (state.view === "result" && state.resultMode === "room") {
    // Keep breakdown live-updated if extra votes arrive while viewing result
    state.rankedResults = computeGroupRankedResults(votes);
    renderResult();
  }

  // Automatically select izakaya as soon as targetCount votes are collected!
  if (
    votes.length >= state.room.targetCount &&
    !state.room.autoTriggered &&
    state.view === "room"
  ) {
    state.room.autoTriggered = true;
    if (prevCount < state.room.targetCount) {
      showToast(`🎉 ${votes.length}人全員の回答が揃いました！居酒屋を選定します`);
    }
    window.setTimeout(() => {
      if (state.view === "room") {
        triggerLiveRoomDecision();
      }
    }, 550);
  }
}

async function submitRoomVoteFromQuiz() {
  const voterId = state.room.pendingVoterId || state.room.myVoterId;
  const fallbackNum = state.room.votes.length + 1;
  const name = state.room.pendingName.trim() || `メンバー${fallbackNum}`;
  const code = encodeAnswers(state.answers);

  try {
    const payload = await publishRoomVote(state.room.id, { voterId, name, code });
    if (state.room.subscriber) {
      state.room.subscriber.addOptimisticVote({
        voterId,
        name,
        code,
        answers: { ...state.answers },
        ts: payload.ts,
      });
    }
    setView("room");
    renderLiveRoom();
    showToast(`✅ ${name} の回答を登録しました！`);

    if (state.room.votes.length >= state.room.targetCount && !state.room.autoTriggered) {
      state.room.autoTriggered = true;
      window.setTimeout(() => {
        if (state.view === "room") {
          triggerLiveRoomDecision();
        }
      }, 500);
    }
  } catch {
    setView("room");
    renderLiveRoom();
    showToast("送信に失敗しました。通信状況を確認してもう一度お試しください");
  }
}

function triggerLiveRoomDecision() {
  if (state.room.votes.length === 0) {
    showToast("まだ回答がありません");
    return;
  }
  state.resultMode = "room";
  state.rankedResults = computeGroupRankedResults(state.room.votes);
  state.activeRankIndex = 0;
  runDecidingAnimation("room");
}

function updateRoomConnectionBadge() {
  const status = state.room.connectionStatus;
  if (status === "live") {
    els.roomLiveBadge.classList.remove("is-connecting");
    els.roomLiveBadgeText.textContent = "リアルタイム同期中";
  } else if (status === "reconnecting") {
    els.roomLiveBadge.classList.add("is-connecting");
    els.roomLiveBadgeText.textContent = "再接続中…";
  } else {
    els.roomLiveBadge.classList.add("is-connecting");
    els.roomLiveBadgeText.textContent = "接続中…";
  }
}

function renderLiveRoom() {
  const votes = state.room.votes;
  const count = votes.length;
  const target = state.room.targetCount;
  const remaining = Math.max(0, target - count);
  const pct = Math.min(100, Math.round((count / target) * 100));

  updateRoomConnectionBadge();

  els.roomTitle.textContent = state.room.eventTitle
    ? `「${state.room.eventTitle}」の呑み決めルーム`
    : "みんなの呑み決めルーム";

  const areaInfo = state.area ? `エリア：${state.area}周辺 ／ ` : "";
  els.roomSubtitle.textContent = `${areaInfo}${target}人分の選択結果がたまると、全員の希望をもとに居酒屋を自動選定します。`;

  els.roomCurrentNum.textContent = String(count);
  els.roomTargetNum.textContent = String(target);
  els.roomBarInner.style.width = `${pct}%`;
  els.roomBarInner.classList.toggle("is-ready", count >= target);

  if (count >= target) {
    els.roomStatusNote.textContent = `🎉 ${count}人揃いました！結果を見られます`;
  } else {
    els.roomStatusNote.textContent = `あと ${remaining}人 で自動選定されます`;
  }

  // Render member chips
  els.roomMembersChips.innerHTML = "";
  votes.forEach((v) => {
    const isSelf = v.voterId === state.room.myVoterId;
    const chip = document.createElement("span");
    chip.className = "member-chip" + (isSelf ? " is-self" : "");
    chip.textContent = isSelf ? `✅ ${v.name}（あなた）` : `✅ ${v.name}`;
    els.roomMembersChips.appendChild(chip);
  });
  for (let i = count; i < target; i += 1) {
    const waitChip = document.createElement("span");
    waitChip.className = "member-chip member-chip-wait";
    waitChip.textContent = `待機中 ${i + 1}`;
    els.roomMembersChips.appendChild(waitChip);
  }

  // Show Result / Early Decide button
  if (count >= target) {
    els.btnRoomShowResult.hidden = false;
    els.btnRoomShowResult.className = "btn btn-primary";
    els.btnRoomShowResultLabel.textContent = `🎉 ${count}人全員の結果から居酒屋を見る！`;
  } else if (count >= 2) {
    els.btnRoomShowResult.hidden = false;
    els.btnRoomShowResult.className = "btn btn-secondary";
    els.btnRoomShowResultLabel.textContent = `今の ${count}人 で先に居酒屋を選定する`;
  } else {
    els.btnRoomShowResult.hidden = true;
  }

  // Check if current browser already voted
  const myVote = votes.find((v) => v.voterId === state.room.myVoterId);
  if (myVote) {
    els.roomVoteCardTitle.textContent = "あなたの回答状況";
    els.roomNotVotedPanel.hidden = true;
    els.roomAlreadyVotedPanel.hidden = false;
    const pickedTags = QUESTIONS.map((q) => {
      const c = q.choices.find((ch) => ch.id === myVote.answers[q.id]);
      return c ? `${c.emoji}${c.short}` : "";
    })
      .filter(Boolean)
      .join(" / ");
    els.roomVotedSummary.innerHTML = `<strong>✅ 回答済み（${escapeHtml(myVote.name)}）</strong><br />${escapeHtml(pickedTags)}`;
  } else {
    els.roomVoteCardTitle.textContent = "あなたの希望を4択で回答する";
    els.roomNotVotedPanel.hidden = false;
    els.roomAlreadyVotedPanel.hidden = true;
  }

  // Share links
  const roomUrl = buildRoomShareUrl();
  els.roomShareUrlText.textContent = roomUrl;
  const titlePart = state.room.eventTitle ? `「${state.room.eventTitle}」` : "今夜の飲み会";
  const areaPart = state.area ? `（${state.area}周辺）` : "";
  const inviteMsg = `${titlePart}${areaPart}の居酒屋をみんなで決めよう！🍻\n下のリンクを開いて4択を選ぶだけで自動集計されます（目標${target}人・返信不要）`;
  els.btnRoomLineShare.href = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(roomUrl)}&text=${encodeURIComponent(inviteMsg)}`;
}

/**
 * Group Room Creator & Offline Relay Board
 */
function openGroupCreator() {
  clearDecidingTimer();
  closeRoomSubscription();
  els.groupEventInput.value = state.group.eventTitle;
  els.groupAreaInput.value = state.area;
  renderGroupCreator();
  setView("group");
}

function setGroupTargetCount(newCount) {
  const clamped = Math.max(2, Math.min(20, Number(newCount) || 8));
  state.group.targetCount = clamped;
  persistOfflineGroup();
  renderGroupCreator();
}

function renderGroupCreator() {
  const count = state.group.votes.length;
  const target = state.group.targetCount;
  const remaining = Math.max(0, target - count);
  const pct = Math.min(100, Math.round((count / target) * 100));

  els.groupTargetVal.textContent = `${target}人`;
  els.groupCountPresets.innerHTML = "";
  GROUP_COUNT_PRESETS.forEach((num) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "area-chip" + (target === num ? " is-selected" : "");
    btn.textContent = `${num}人`;
    btn.addEventListener("click", () => setGroupTargetCount(num));
    els.groupCountPresets.appendChild(btn);
  });

  // Reopen last room button if one was created in the last 12 hours
  const lastRoom = loadLastRoom();
  const isFresh = lastRoom && Date.now() - (lastRoom.savedAt || 0) < 12 * 60 * 60 * 1000;
  els.btnReopenLastRoom.hidden = !isFresh;
  if (isFresh) {
    const labelName = lastRoom.eventTitle ? `「${lastRoom.eventTitle}」` : `${lastRoom.targetCount}人用ルーム`;
    els.btnReopenLastRoomLabel.textContent = `さきほどのルームを開く（${labelName}）`;
  }

  // Offline relay status inside <details>
  els.tallyCurrentNum.textContent = String(count);
  els.tallyTargetNum.textContent = String(target);
  els.tallyStatusNote.textContent =
    count >= target ? `🎉 ${count}人揃いました` : `あと ${remaining}人`;
  els.tallyBarInner.style.width = `${pct}%`;
  els.tallyBarInner.classList.toggle("is-ready", count >= target);

  els.votesList.innerHTML = "";
  if (count === 0) {
    const empty = document.createElement("div");
    empty.className = "votes-empty";
    empty.textContent = "まだ端末内の回答はありません。";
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
          </div>
          <div class="vote-item-tags">${escapeHtml(tagsText)}</div>
        </div>
        <button type="button" class="vote-remove-btn" aria-label="削除">×</button>
      `;
      row.querySelector(".vote-remove-btn").addEventListener("click", () => {
        state.group.votes = state.group.votes.filter((v) => v.id !== vote.id);
        persistOfflineGroup();
        renderGroupCreator();
      });
      els.votesList.appendChild(row);
    });
  }

  els.btnGroupDecide.disabled = count === 0;
  els.btnGroupDecideLabel.textContent =
    count === 0 ? "回答がたまると選定できます" : `端末内の ${count}人 で居酒屋を選定する`;
  els.btnStartRelayLabel.textContent = `この端末で順番に入力する（${count + 1}人目 / ${target}人）`;
  els.btnGroupClear.hidden = count === 0;
}

function triggerOfflineGroupDecision() {
  if (state.group.votes.length === 0) return;
  state.resultMode = "group-offline";
  state.rankedResults = computeGroupRankedResults(state.group.votes);
  state.activeRankIndex = 0;
  runDecidingAnimation("group-offline");
}

function showRelayPassScreen(justSavedName) {
  const count = state.group.votes.length;
  const target = state.group.targetCount;
  const nextNum = count + 1;
  const remain = Math.max(0, target - count);

  els.relayPassKicker.textContent = `✅ ${justSavedName} の回答を記録しました（現在 ${count} / ${target}人）`;
  els.relayPassTitle.textContent = `次は ${nextNum}人目 の番です`;
  els.relayPassDesc.textContent = `あと ${remain}人 入力すると、${target}人全員の希望から自動で居酒屋を選定します。`;
  els.relayNextName.value = "";
  els.relayNextName.placeholder = `空欄なら「${nextNum}人目」として記録されます`;
  els.btnRelayNextLabel.textContent = `${nextNum}人目の4択をはじめる`;
  setView("relay-pass");
}

/**
 * Solo Scoring & Random Mode
 */
function computeSoloRankedResults(answersObj = state.answers) {
  const weights = { scene: 1.0, food: 1.35, drink: 1.05, budget: 1.15 };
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
  } else if (mode === "room" || mode === "group-offline") {
    const count = getActiveGroupVotes().length;
    els.decidingTitle.textContent = `${count}人全員の希望からベストを厳選中…`;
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
  const activeVotes = getActiveGroupVotes();
  const isGroup =
    (state.resultMode === "room" || state.resultMode === "group-offline") && activeVotes.length > 0;

  if (isGroup) {
    const count = activeVotes.length;
    const eventTitle = state.resultMode === "room" ? state.room.eventTitle : state.group.eventTitle;
    const titlePrefix = eventTitle ? `「${eventTitle}」` : "";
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

  els.groupBreakdownCard.hidden = !isGroup;
  els.btnBackGroupBoard.hidden = !isGroup;
  if (isGroup) {
    els.btnBackGroupBoard.textContent =
      state.resultMode === "room" ? "集計ルームに戻る" : "グループ画面に戻る";
    renderGroupBreakdown(activeVotes);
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

function renderGroupBreakdown(votes) {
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
  // Keep room URL intact if we are in an active live room, otherwise update URL bar to result link
  if (state.resultMode !== "room") {
    syncBrowserUrlTo(shareUrl);
  }
  els.shareUrlText.textContent = shareUrl;

  const areaLabel = state.area ? `（${state.area}周辺）` : "";
  const activeVotes = getActiveGroupVotes();
  const headerText =
    (state.resultMode === "room" || state.resultMode === "group-offline") && activeVotes.length > 0
      ? `${activeVotes.length}人の呑み決め結果が決定！🏮${areaLabel}`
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
  const activeVotes = getActiveGroupVotes();
  const titleLine =
    (state.resultMode === "room" || state.resultMode === "group-offline") && activeVotes.length > 0
      ? `🍻 ${activeVotes.length}人の呑み決め結果：${style.emoji} ${style.name}`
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
 * Hydrate Initial State from localStorage & Query Params
 */
function hydrateInitialState() {
  const saved = loadGroupSession();
  if (saved) {
    state.group.targetCount = Math.max(2, Math.min(20, Number(saved.targetCount) || 8));
    state.group.eventTitle = saved.eventTitle || "";
    state.group.votes = saved.votes || [];
    if (saved.area) setArea(saved.area);
  }

  const params = new URLSearchParams(window.location.search);

  // 1. Online Live Room link (?room=xxxx&n=8&area=...&title=...)
  const roomParam = sanitizeRoomId(params.get("room"));
  if (roomParam) {
    enterLiveRoom({
      id: roomParam,
      targetCount: params.get("n") || 8,
      eventTitle: params.get("title") || "",
      area: params.get("area") || "",
    });
    return;
  }

  // 2. Shared result link (?style=xxxx&area=...)
  const areaParam = params.get("area");
  if (areaParam) setArea(areaParam);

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

  // Area inputs
  els.startAreaInput.addEventListener("input", (e) => setArea(e.target.value));
  els.startAreaClear.addEventListener("click", () => {
    setArea("");
    els.startAreaInput.focus();
  });
  els.resultAreaInput.addEventListener("input", (e) => setArea(e.target.value));
  els.groupAreaInput.addEventListener("input", (e) => setArea(e.target.value));

  // Start view actions
  els.btnStartQuiz.addEventListener("click", () => startQuiz("solo"));
  els.btnOpenGroup.addEventListener("click", openGroupCreator);
  els.btnRandomPick.addEventListener("click", startRandomPick);
  els.btnCopyAppUrl.addEventListener("click", () => {
    copyText(getBaseUrl(), "「呑み決め」のURLをコピーしました！");
  });

  // Quiz back
  els.btnQuizBack.addEventListener("click", handleQuizBack);

  // Group creator view
  els.btnTargetMinus.addEventListener("click", () =>
    setGroupTargetCount(state.group.targetCount - 1)
  );
  els.btnTargetPlus.addEventListener("click", () =>
    setGroupTargetCount(state.group.targetCount + 1)
  );
  els.groupEventInput.addEventListener("input", (e) => {
    state.group.eventTitle = e.target.value.trim();
    persistOfflineGroup();
  });
  els.btnCreateLiveRoom.addEventListener("click", createAndEnterLiveRoom);
  els.btnReopenLastRoom.addEventListener("click", () => {
    const last = loadLastRoom();
    if (last && last.id) {
      enterLiveRoom(last);
    }
  });

  // Offline relay fallback
  els.btnStartRelay.addEventListener("click", () => {
    state.group.relayCurrentName = "";
    startQuiz("relay");
  });
  els.btnGroupDecide.addEventListener("click", triggerOfflineGroupDecision);
  els.btnGroupClear.addEventListener("click", () => {
    state.group.votes = [];
    clearGroupSession();
    persistOfflineGroup();
    renderGroupCreator();
    showToast("端末内の回答をリセットしました");
  });

  // Live room events
  els.btnRoomRefresh.addEventListener("click", async () => {
    if (state.room.subscriber) {
      await state.room.subscriber.syncNow();
      showToast("最新の回答状況を取得しました");
    }
  });
  els.btnRoomShowResult.addEventListener("click", triggerLiveRoomDecision);

  els.btnRoomVoteStart.addEventListener("click", () => {
    state.room.pendingVoterId = state.room.myVoterId;
    state.room.pendingName = els.roomMyName.value.trim();
    startQuiz("room-vote");
  });

  els.btnRoomRevote.addEventListener("click", () => {
    const existing = state.room.votes.find((v) => v.voterId === state.room.myVoterId);
    state.room.pendingVoterId = state.room.myVoterId;
    state.room.pendingName = existing ? existing.name : "";
    startQuiz("room-vote");
  });

  els.btnRoomProxyVote.addEventListener("click", () => {
    const nextNum = state.room.votes.length + 1;
    state.room.pendingVoterId = generateProxyVoterId();
    state.room.pendingName = `メンバー${nextNum}`;
    startQuiz("room-proxy");
  });

  els.btnCopyRoomUrl.addEventListener("click", () => {
    copyText(buildRoomShareUrl(), "集計ルームのURLをコピーしました！");
  });

  els.btnCopyRoomMsg.addEventListener("click", () => {
    const roomUrl = buildRoomShareUrl();
    const titlePart = state.room.eventTitle ? `「${state.room.eventTitle}」` : "今夜の飲み会";
    const areaPart = state.area ? `（${state.area}周辺）` : "";
    const msg = `${titlePart}${areaPart}の居酒屋をみんなで決めよう！🍻\n下のリンクを開いて4択を選ぶだけで自動集計されます（目標${state.room.targetCount}人・返信不要）\n${roomUrl}`;
    copyText(msg, "LINE用の案内文とルームURLをコピーしました！");
  });

  // Relay pass events
  els.btnRelayNextStart.addEventListener("click", () => {
    state.group.relayCurrentName = els.relayNextName.value.trim();
    startQuiz("relay");
  });
  els.btnRelayBackBoard.addEventListener("click", openGroupCreator);

  // Result view events
  els.btnCopyLink.addEventListener("click", () => {
    const current = state.rankedResults[state.activeRankIndex];
    if (!current) return;
    copyText(buildResultShareUrl(current.style.id), "結果の専用URLをコピーしました！");
  });
  els.btnCopyResult.addEventListener("click", copyResultToClipboard);
  els.btnBackGroupBoard.addEventListener("click", () => {
    if (state.resultMode === "room" && state.room.id) {
      renderLiveRoom();
      setView("room");
    } else {
      openGroupCreator();
    }
  });
  els.btnRetryQuiz.addEventListener("click", () => startQuiz("solo"));
  els.btnRerollRandom.addEventListener("click", startRandomPick);

  // Keyboard shortcuts during quiz
  document.addEventListener("keydown", (e) => {
    if (state.view !== "quiz") return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

    if (e.key >= "1" && e.key <= "4") {
      const idx = Number(e.key) - 1;
      const cards = els.choicesGrid.querySelectorAll(".choice-card");
      if (cards[idx]) cards[idx].click();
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
