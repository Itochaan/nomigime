/**
 * 呑み決め (Nomigime) — サイト内完結リアルタイム同期モジュール (ntfy.sh ベース)
 *
 * アカウント登録不要・サーバー構築不要で、同じルームURLを開いたメンバー同士の
 * 4択回答をリアルタイムに同期・集計します（データ保持目安: 約12時間）。
 */

import { decodeCode } from "./group.js";

const DEFAULT_RELAY_ORIGIN = "https://ntfy.sh";
const TOPIC_PREFIX = "nomigime-r1-";
const VOTER_STORAGE_PREFIX = "nomigime_voter_v1_";

/**
 * リレー先オリジンを取得（本番は常に https://ntfy.sh、localhost 検証時のみ ?relay=... を許可）
 */
export function getRelayOrigin() {
  const isLocal =
    window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
  if (isLocal) {
    const custom = new URLSearchParams(window.location.search).get("relay");
    if (custom && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(custom)) {
      return custom.replace(/\/$/, "");
    }
  }
  return DEFAULT_RELAY_ORIGIN;
}

/**
 * 推測不可能なランダムルームIDを生成（16文字の英小文字+数字）
 */
export function generateRoomId() {
  const alphabet = "abcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(16);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

/**
 * ルームIDのサニタイズ（英数字とハイフンのみ許可）
 */
export function sanitizeRoomId(raw) {
  const cleaned = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 32);
  return cleaned.length >= 6 ? cleaned : "";
}

/**
 * この端末・このルーム固有の voterId を取得または生成
 */
export function getOrCreateVoterId(roomId) {
  const key = `${VOTER_STORAGE_PREFIX}${roomId}`;
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
  } catch {
    // ignore
  }
  const fresh = `u_${generateRoomId().slice(0, 10)}`;
  try {
    window.localStorage.setItem(key, fresh);
  } catch {
    // ignore
  }
  return fresh;
}

/**
 * 代理入力（同じ端末で別の人の分を追加）用に新しい voterId を発行
 */
export function generateProxyVoterId() {
  return `p_${generateRoomId().slice(0, 10)}`;
}

function getTopicName(roomId) {
  return `${TOPIC_PREFIX}${roomId}`;
}

/**
 * ntfy の message 文字列をパースして投票イベントを復元
 */
function parseRoomEvent(ntfyRecord) {
  if (!ntfyRecord || ntfyRecord.event !== "message" || !ntfyRecord.message) {
    return null;
  }
  try {
    const data = JSON.parse(ntfyRecord.message);
    if (!data || data.v !== 1 || typeof data.voterId !== "string") return null;

    if (data.type === "vote") {
      const decoded = decodeCode(data.code);
      if (!decoded) return null;
      return {
        type: "vote",
        voterId: data.voterId.slice(0, 32),
        name: String(data.name || "").trim().slice(0, 16) || "メンバー",
        code: decoded.code,
        answers: decoded.answers,
        ts: Number(data.ts) || (ntfyRecord.time ? ntfyRecord.time * 1000 : Date.now()),
        msgId: ntfyRecord.id || "",
      };
    }

    if (data.type === "remove") {
      return {
        type: "remove",
        voterId: data.voterId.slice(0, 32),
        ts: Number(data.ts) || (ntfyRecord.time ? ntfyRecord.time * 1000 : Date.now()),
        msgId: ntfyRecord.id || "",
      };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * イベント列から重複排除・最新上書き済みの投票リストを構築
 */
export function reduceEventsToVotes(events) {
  const byVoter = new Map();
  const sorted = [...events].sort((a, b) => a.ts - b.ts);

  sorted.forEach((ev) => {
    if (ev.type === "remove") {
      byVoter.delete(ev.voterId);
    } else if (ev.type === "vote") {
      byVoter.set(ev.voterId, {
        id: ev.voterId,
        voterId: ev.voterId,
        name: ev.name,
        code: ev.code,
        answers: ev.answers,
        ts: ev.ts,
      });
    }
  });

  return [...byVoter.values()].sort((a, b) => a.ts - b.ts);
}

/**
 * 1票をリアルタイムルームへ送信
 */
export async function publishRoomVote(roomId, { voterId, name, code }) {
  const origin = getRelayOrigin();
  const topic = getTopicName(roomId);
  const payload = {
    v: 1,
    type: "vote",
    voterId,
    name: String(name || "").trim().slice(0, 16) || "メンバー",
    code,
    ts: Date.now(),
  };

  const res = await fetch(`${origin}/${topic}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return payload;
}

/**
 * キャッシュ済みの全投票を1回取得 (NDJSON poll)
 */
export async function fetchRoomEvents(roomId) {
  const origin = getRelayOrigin();
  const topic = getTopicName(roomId);
  const res = await fetch(`${origin}/${topic}/json?poll=1&since=all&_=${Date.now()}`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const text = await res.text();
  const events = [];
  text.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const rec = JSON.parse(trimmed);
      const parsed = parseRoomEvent(rec);
      if (parsed) events.push(parsed);
    } catch {
      // ignore malformed lines
    }
  });
  return events;
}

/**
 * ルームをリアルタイム購読するクライアント
 * - 初回は poll=1&since=all で既存票を確実に取得
 * - 同時に EventSource (/sse?since=all) でリアルタイム受信
 * - SSE 切断時のフォールバックとして定期ポーリングも自動併用
 */
export function createRoomSubscriber(roomId, { onVotesChange, onStatusChange }) {
  const origin = getRelayOrigin();
  const topic = getTopicName(roomId);

  let closed = false;
  let eventSource = null;
  let fallbackPollTimer = null;
  const eventMap = new Map(); // key: msgId or `${voterId}:${ts}`

  function emitVotes() {
    if (closed) return;
    const votes = reduceEventsToVotes([...eventMap.values()]);
    onVotesChange(votes);
  }

  function ingestEvent(ev) {
    if (!ev) return;
    const key = ev.msgId || `${ev.voterId}:${ev.ts}:${ev.type}`;
    if (eventMap.has(key)) return;
    eventMap.set(key, ev);
    emitVotes();
  }

  async function syncNow() {
    if (closed) return;
    try {
      const events = await fetchRoomEvents(roomId);
      let changed = false;
      events.forEach((ev) => {
        const key = ev.msgId || `${ev.voterId}:${ev.ts}:${ev.type}`;
        if (!eventMap.has(key)) {
          eventMap.set(key, ev);
          changed = true;
        }
      });
      if (changed || eventMap.size === 0) {
        emitVotes();
      }
      onStatusChange("live");
    } catch {
      onStatusChange("reconnecting");
    }
  }

  function startSSE() {
    if (closed || typeof window.EventSource === "undefined") return;
    try {
      const url = `${origin}/${topic}/sse?since=all`;
      eventSource = new EventSource(url);

      eventSource.onopen = () => {
        if (closed) return;
        onStatusChange("live");
      };

      eventSource.onmessage = (e) => {
        if (closed || !e.data) return;
        try {
          const rec = JSON.parse(e.data);
          const parsed = parseRoomEvent(rec);
          if (parsed) ingestEvent(parsed);
        } catch {
          // ignore keepalive/open frames
        }
      };

      eventSource.onerror = () => {
        if (closed) return;
        onStatusChange("reconnecting");
      };
    } catch {
      onStatusChange("reconnecting");
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState === "visible" && !closed) {
      syncNow();
    }
  }

  onStatusChange("connecting");
  syncNow();
  startSSE();
  // Lightweight safety poll every 12 seconds in case mobile network drops SSE silently
  fallbackPollTimer = window.setInterval(syncNow, 12000);
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return {
    syncNow,
    addOptimisticVote(voteObj) {
      ingestEvent({
        type: "vote",
        voterId: voteObj.voterId,
        name: voteObj.name,
        code: voteObj.code,
        answers: voteObj.answers,
        ts: voteObj.ts || Date.now(),
        msgId: `opt_${voteObj.voterId}_${voteObj.ts || Date.now()}`,
      });
    },
    close() {
      closed = true;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      if (fallbackPollTimer) {
        window.clearInterval(fallbackPollTimer);
        fallbackPollTimer = null;
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    },
  };
}
