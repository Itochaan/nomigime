/**
 * 呑み決め (Nomigime) — グループ集計・回答コード・コンセンサス選定モジュール
 *
 * 回答コード仕様:
 *   NM:1234  (各桁 1〜4 が QUESTIONS[0..3] の choices インデックス+1 に対応)
 *   LINE貼付テキスト例:
 *     [呑み決め] 田中 | NM:1212
 *   雑談やタイムスタンプが混じったLINEのコピペからも自動抽出可能。
 */

import { QUESTIONS, IZAKAYA_STYLES } from "./data.js";

const STORAGE_KEY = "nomigime_group_session_v1";

/**
 * 4問の回答オブジェクト { scene, food, drink, budget } を "NM:1234" 形式にエンコード
 */
export function encodeAnswers(answers) {
  const digits = QUESTIONS.map((q) => {
    const idx = q.choices.findIndex((c) => c.id === answers[q.id]);
    return idx >= 0 ? String(idx + 1) : "1";
  });
  return `NM:${digits.join("")}`;
}

/**
 * "NM:1234" または "1234" を回答オブジェクトにデコード。不正なら null
 */
export function decodeCode(codeStr) {
  const match = String(codeStr).toUpperCase().match(/NM[:\-]?([1-4]{4})/);
  if (!match) return null;
  const digits = match[1];
  const answers = {};
  QUESTIONS.forEach((q, idx) => {
    const choiceIdx = Number(digits[idx]) - 1;
    answers[q.id] = q.choices[choiceIdx].id;
  });
  return {
    code: `NM:${digits}`,
    answers,
  };
}

/**
 * メンバーがLINEに貼り付ける共有用テキストを生成
 */
export function formatMemberShareMessage(name, answers, eventTitle = "") {
  const cleanName = (name || "メンバー").replace(/[\r\n|]+/g, " ").trim().slice(0, 16) || "メンバー";
  const code = encodeAnswers(answers);
  const summary = QUESTIONS.map((q) => {
    const picked = q.choices.find((c) => c.id === answers[q.id]);
    return picked ? picked.short : "";
  })
    .filter(Boolean)
    .join(" / ");
  const header = eventTitle ? `[呑み決め・${eventTitle}]` : "[呑み決め]";
  return `${header} ${cleanName} | ${code}（${summary}）`;
}

/**
 * LINEやチャットからまとめてペーストされたテキストから回答を一括抽出
 * 1行に1件でも複数件混ざっていても対応する。
 */
export function parsePastedVotes(rawText, existingCount = 0) {
  const results = [];
  if (!rawText || !rawText.trim()) return results;

  const lines = rawText.split(/\r?\n/);
  let autoIndex = existingCount;

  lines.forEach((line) => {
    const matches = [...line.matchAll(/NM[:\-]?([1-4]{4})/gi)];
    if (matches.length === 0) return;

    matches.forEach((m, mIdx) => {
      const decoded = decodeCode(`NM:${m[1]}`);
      if (!decoded) return;

      // 名前を抽出: "[呑み決め...] 名前 | NM:..." または "名前: NM:..." パターン
      let name = "";
      if (mIdx === 0) {
        const beforeCode = line.slice(0, m.index).trim();
        const bracketPipe = beforeCode.match(/\]\s*([^|｜:：]+?)\s*[|｜]\s*$/);
        const plainPipe = beforeCode.match(/([^|｜\t]+?)\s*[|｜:：]\s*$/);
        if (bracketPipe && bracketPipe[1].trim()) {
          name = bracketPipe[1].trim();
        } else if (plainPipe && plainPipe[1].trim()) {
          // 時刻(18:30など)だけの場合は除外
          const candidate = plainPipe[1].replace(/^\[.*?\]\s*/, "").trim();
          if (candidate && !/^\d{1,2}:\d{2}$/.test(candidate)) {
            name = candidate;
          }
        }
      }

      autoIndex += 1;
      const finalName = (name || `メンバー${autoIndex}`).slice(0, 16);
      results.push({
        id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: finalName,
        code: decoded.code,
        answers: decoded.answers,
      });
    });
  });

  return results;
}

/**
 * 複数人の回答から居酒屋スタイルをコンセンサス選定
 * - 全員の平均マッチ度 (80%) + 最低スコアの底上げ (20%) で、誰か1人だけ大外れしないお店を優先
 */
export function computeGroupRankedResults(votes) {
  const weights = {
    scene: 1.0,
    food: 1.35,
    drink: 1.05,
    budget: 1.15,
  };
  const maxPerPerson = 6 * (weights.scene + weights.food + weights.drink + weights.budget);

  if (!votes || votes.length === 0) return [];

  const scored = IZAKAYA_STYLES.map((style, index) => {
    const personScores = votes.map((vote) => {
      let s = 0;
      Object.entries(weights).forEach(([axis, weight]) => {
        const answerVal = vote.answers[axis];
        const raw = style.tags[axis]?.[answerVal] ?? 0;
        s += raw * weight;
      });
      return s;
    });

    const avgScore = personScores.reduce((acc, v) => acc + v, 0) / personScores.length;
    const minScore = Math.min(...personScores);
    const consensusScore = avgScore * 0.8 + minScore * 0.2;

    const ratio = consensusScore / maxPerPerson;
    const percent = Math.min(99, Math.max(68, Math.round(62 + ratio * 44)));

    return {
      style,
      score: consensusScore,
      avgScore,
      minScore,
      percent,
      index,
    };
  });

  scored.sort((a, b) => b.score - a.score || b.avgScore - a.avgScore || a.index - b.index);
  return scored.slice(0, 3);
}

/**
 * 4質問それぞれの得票内訳を計算
 */
export function computeVoteBreakdown(votes) {
  const total = votes.length || 1;
  return QUESTIONS.map((q) => {
    const counts = q.choices.map((choice) => {
      const count = votes.filter((v) => v.answers[q.id] === choice.id).length;
      return {
        ...choice,
        count,
        percent: Math.round((count / total) * 100),
      };
    });
    const maxCount = Math.max(...counts.map((c) => c.count), 0);
    return {
      questionId: q.id,
      title: q.title,
      shortTitle:
        q.id === "scene"
          ? "シチュエーション"
          : q.id === "food"
            ? "食べたい料理"
            : q.id === "drink"
              ? "一杯目の気分"
              : "予算感",
      choices: counts.map((c) => ({
        ...c,
        isTop: maxCount > 0 && c.count === maxCount,
      })),
    };
  });
}

/**
 * localStorage に幹事の進行中セッションを保存／読込
 */
export function loadGroupSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.votes)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveGroupSession(session) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function clearGroupSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
