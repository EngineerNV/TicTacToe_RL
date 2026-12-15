export type Settings = {
  alpha: number;
  gamma: number;
  exploration: number;
  minimum: number;
  win: number;
  draw: number;
  loss: number;
};
export type Model = {
  id: number;
  name: string;
  games: number;
  states: number;
  settings: Settings;
};
export type Data = { models: Model[]; scores: [string, number, number][] };
export type Result = {
  moves: number[];
  winner: number | null;
  view: null | { values: (number | null)[]; action: number; player: number };
  lessons: {
    player: number;
    action: number;
    before: number;
    after: number;
    preferred: number;
    reward: number;
  }[];
  scores: number[];
  epsilon: number;
  models: Model[];
};
export type Stats = {
  series: number[][];
  recent: {
    id: number;
    o: string;
    x: string;
    scope: string;
    winner: number;
    moves: string;
    lesson: string;
  }[];
  openings: number[][];
  pairs: string[];
};
export const positions = [
  "Top left",
  "Top middle",
  "Top right",
  "Middle left",
  "Center",
  "Middle right",
  "Bottom left",
  "Bottom middle",
  "Bottom right",
];
export const kinds: Record<string, string> = {
  learn: "Learning AI",
  frozen: "Frozen AI",
  random: "Random bot",
  minimax: "Minimax",
  human: "You",
};
export function label(key: string, models: Model[]) {
  const [kind, id] = key.split(":");
  return id
    ? models.find((m) => m.id === +id)?.name +
        (kind === "frozen" ? " (fixed)" : "")
    : kinds[kind];
}
export function seat(key: string) {
  const [kind, id] = key.split(":");
  return { kind, model: Number(id || 1) };
}
export const number = (n: number) => n.toLocaleString("en-US");
export const signed = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2);
export async function api<T>(path: string, data?: unknown): Promise<T> {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const body = await r.json();
  if (!r.ok)
    throw Error(
      typeof body.detail === "string"
        ? body.detail
        : "Check your settings or model format.",
    );
  return body;
}
