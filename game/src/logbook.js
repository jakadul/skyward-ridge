// The pilot's logbook: the best score and medal earned on each sortie, kept between sessions in
// the browser's storage. A completed sortie earns bronze; beating the mission's silver and gold
// marks (missions.js `medals`) earns more. The HUD lists every sortie with its medal and best.
import { MISSIONS } from './missions.js';

const KEY = 'skyward-ridge-logbook-v1';
export const MEDAL_NAMES = ['', 'Bronze', 'Silver', 'Gold'];

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

function save(book) {
  try {
    localStorage.setItem(KEY, JSON.stringify(book));
  } catch {
    // Private windows may refuse storage; the logbook then lasts this session only.
  }
}

/** The medal a finished sortie earns: 0 none, 1 bronze, 2 silver, 3 gold. */
export function medalFor(mission, success, points) {
  if (!success) return 0;
  const [silver, gold] = mission.medals || [Infinity, Infinity];
  return points >= gold ? 3 : points >= silver ? 2 : 1;
}

export function createLogbook() {
  let book = load();

  /** Enter a finished sortie; returns the medal and whether it beat the previous best. */
  function record(missionId, success, points) {
    const mission = MISSIONS.find((m) => m.id === missionId);
    if (!mission) return { medal: 0, best: false };
    const medal = medalFor(mission, success, points);
    const prev = book[missionId] || { medal: 0, best: 0, flown: 0 };
    const entry = { medal: Math.max(prev.medal, medal), best: Math.max(prev.best, success ? points : 0), flown: prev.flown + 1 };
    book = { ...book, [missionId]: entry };
    save(book);
    return { medal, best: success && points > prev.best };
  }

  /** One row per sortie, in campaign order, for the HUD and the title screen. */
  function rows(currentId) {
    return MISSIONS.map((m, i) => {
      const e = book[m.id] || { medal: 0, best: 0, flown: 0 };
      return { n: i + 1, id: m.id, title: m.title, tag: m.tag, medal: e.medal, best: e.best, flown: e.flown, current: m.id === currentId };
    });
  }

  function totals() {
    const r = rows();
    return { medals: r.reduce((a, x) => a + x.medal, 0), max: r.length * 3, done: r.filter((x) => x.medal > 0).length };
  }

  /** Screenshot scenes stand the logbook at a saved campaign, as a returning pilot would see it. */
  function restore(saved) {
    book = { ...saved };
  }

  return { record, rows, totals, restore };
}
