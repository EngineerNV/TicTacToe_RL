import React, { useState, useEffect } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  FlaskConical,
  LineChart,
  Save,
  Plus,
  X,
  Database,
} from "lucide-react";
import { api, Model, Settings, Stats, number, label, positions } from "./api";
import { Props, Board, Lesson } from "./game";

const fields: [keyof Settings, string, string][] = [
  ["alpha", "Learning rate", "How strongly new games change move values"],
  ["gamma", "Discount factor", "Weight of future rewards"],
  [
    "exploration",
    "Initial exploration",
    "Chance of a random move at the start of an Arena run",
  ],
  [
    "minimum",
    "Minimum exploration",
    "Chance of a random move at the end of a run",
  ],
  ["win", "Win", "Reward for winning"],
  ["draw", "Draw", "Reward for a tie"],
  ["loss", "Loss", "Penalty for losing"],
];
export function Lab({
  data,
  model,
  select,
  refresh,
  fail,
  go,
}: Props & { select: (id: number) => void }) {
  const [settings, change] = useState(model.settings),
    [name, setName] = useState(""),
    [source, base] = useState("openings");
  const [file, upload] = useState<File>(),
    [message, say] = useState(""),
    [pending, wait] = useState(false);
  useEffect(() => {
    change(model.settings);
    say("");
  }, [model.id]);
  async function create(e: React.FormEvent) {
    e.preventDefault();
    wait(true);
    try {
      const table =
        source === "import" && file ? JSON.parse(await file.text()) : undefined;
      const models = await api<Model[]>("model", {
        name,
        source: source === "copy" ? model.id : source,
        table,
      });
      refresh(models);
      select(models.at(-1)!.id);
      setName("");
    } catch (e) {
      fail(e as Error);
    } finally {
      wait(false);
    }
  }
  async function save() {
    wait(true);
    try {
      refresh(await api<Model[]>("settings/" + model.id, settings));
      say("Saved");
    } catch (e) {
      fail(e as Error);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="report">
      <h1>
        <FlaskConical />
        Model lab
      </h1>
      <div className="columns">
        <section className="panel pad controls">
          <div className="row">
            <h2>Active model</h2>
            <a
              className="link"
              href={"/api/model/" + model.id}
              download={model.name + ".json"}
            >
              <Download />
              Export
            </a>
          </div>
          <select
            aria-label="Active model"
            disabled={pending}
            value={model.id}
            onChange={(e) => select(+e.target.value)}
          >
            {data.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {number(m.states)} states
              </option>
            ))}
          </select>
          <p>
            Active in Play and Arena. Changes from completed games save
            automatically.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => go("Play")}>
              Play <ArrowRight />
            </button>
            <button className="secondary" onClick={() => go("Arena")}>
              Train in Arena
            </button>
          </div>
          <hr />
          <form onSubmit={create}>
            <h2>
              <Plus />
              New model
            </h2>
            <label>
              Model name
              <input
                maxLength={30}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Name your AI"
              />
            </label>
            <label>
              Starting point
              <select value={source} onChange={(e) => base(e.target.value)}>
                <option value="openings">Pretrain · Openings</option>
                <option value="solved">Pretrain · All positions</option>
                <option value="blank">Blank · Learn from scratch</option>
                <option value="seed">Original Q-Learner</option>
                <option value="copy">Copy active model / checkpoint</option>
                <option value="import">Import Q-table</option>
              </select>
            </label>
            {source === "import" ? (
              <input
                type="file"
                accept=".json"
                required
                onChange={(e) => upload(e.target.files?.[0])}
              />
            ) : (
              <p>
                {
                  (
                    {
                      openings:
                        "334 positions covering the first four turns. Learn the rest by playing.",
                      solved:
                        "4,520 solved boards. Use frozen mode to preserve perfect play.",
                      blank: "All move values start at zero.",
                      seed: "The bundled model with corrected player labels.",
                      copy:
                        "Keep a separate snapshot of " +
                        model.name +
                        ", including its settings.",
                    } as Record<string, string>
                  )[source]
                }
              </p>
            )}
            <button className="secondary full" disabled={pending}>
              Create and select
            </button>
          </form>
          <a href="/api/positions" download="positions.json" className="link">
            <Database />
            Download 16,167 labeled moves
          </a>
        </section>
        <section className="panel pad tuning">
          <h2>Learning settings</h2>
          <div className="tabs">
            {["Default", "Cautious", "Curious"].map((preset, i) => (
              <button
                key={preset}
                onClick={() => {
                  say("");
                  change({
                    alpha: [0.6, 0.35, 0.75][i],
                    gamma: 0.8,
                    exploration: [0.9, 0.35, 1][i],
                    minimum: [0.05, 0.02, 0.2][i],
                    win: 10,
                    draw: 5,
                    loss: [-40, -65, -25][i],
                  });
                }}
              >
                {preset}
              </button>
            ))}
          </div>
          {fields.map(([key, title, hint], i) => (
            <label key={key}>
              <div className="row">
                {title}
                <code>{settings[key]}</code>
              </div>
              <input
                type="range"
                step={i < 4 ? 0.01 : 1}
                min={i > 4 ? -100 : 0}
                max={i < 4 ? 1 : i === 6 ? 0 : 100}
                value={settings[key]}
                onChange={(e) => {
                  say("");
                  change({ ...settings, [key]: +e.target.value });
                }}
              />
              <small>{hint}</small>
            </label>
          ))}
          <button
            className="primary full"
            disabled={pending || settings.minimum > settings.exploration}
            onClick={save}
          >
            <Save />
            {message || "Save settings"}
          </button>
          {settings.minimum > settings.exploration && (
            <p>Lower minimum exploration to match the starting rate.</p>
          )}
        </section>
      </div>
    </main>
  );
}
function Trend({ rows }: { rows: number[][] }) {
  const [metric, choose] = useState(0),
    [idx, inspect] = useState(-1);
  const names = ["X wins", "X reward", "Exploration", "X states"];
  const values = rows.map((r, i) => {
    const start = rows.findIndex((s) => s[0] > r[0] - 100);
    const window = rows.slice(start, i + 1);
    return [
      (100 * window.reduce((a, t) => a + t[3], 0)) /
        (r[0] - (rows[start - 1]?.[0] || 0)),
      r[4],
      r[5] * 100,
      r[6],
    ][metric];
  });
  const hi = metric === 0 || metric === 2 ? 100 : Math.max(1, ...values),
    lo = Math.min(...values, 0);
  const x = (i: number) => (i * 500) / Math.max(1, values.length - 1);
  const y = (v: number) => 140 - ((v - lo) / (hi - lo)) * 130;
  const selected = idx >= 0 && idx < rows.length ? idx : rows.length - 1;
  const path = values.map((v, i) => x(i) + "," + y(v)).join(" ");
  return (
    <>
      <div className="tabs">
        {names.map((m, i) => (
          <button
            key={m}
            className={metric === i ? "active" : ""}
            onClick={() => choose(i)}
          >
            {m}
          </button>
        ))}
      </div>
      <div className="row charthead">
        <span>
          {metric === 0
            ? rows[0][0] > 100
              ? "X wins per " + number(rows[0][0]) + " games"
              : "Rolling X win rate"
            : names[metric]}
        </span>
        <code>
          #{number(rows[selected][0])} ·{" "}
          {values[selected] == null
            ? "—"
            : +values[selected].toFixed(1) +
              (metric === 0 || metric === 2 ? "%" : "")}
        </code>
      </div>
      {metric === 3 && values.some((v) => v == null) ? (
        <p>Choose a matchup with a Q-learning model as X.</p>
      ) : (
        <svg
          className="chart"
          viewBox="-60 0 575 178"
          onPointerLeave={() => inspect(-1)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            inspect(
              Math.round(
                Math.max(
                  0,
                  Math.min(
                    1,
                    (((e.clientX - box.left) / box.width) * 575 - 60) / 500,
                  ),
                ) *
                  (rows.length - 1),
              ),
            );
          }}
        >
          <defs>
            <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#55ede4" stopOpacity=".3" />
              <stop offset="1" stopColor="#55ede4" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[10, 42.5, 75, 107.5, 140].map((y) => (
            <path
              key={y}
              d={"M0 " + y + "h500"}
              stroke="#2b3453"
              strokeDasharray="4 4"
            />
          ))}
          <g fill="#a4b0cc" fontSize="14" fontFamily="var(--mono)">
            {[hi, (hi + lo) / 2, lo].map((v) => (
              <text key={v} textAnchor="end" x="-11" y={y(v) + 5}>
                {+v.toFixed(1)}
                {metric % 2 === 0 ? "%" : ""}
              </text>
            ))}
            <text y="166">#{number(rows[0][0])}</text>
            <text y="166" x="500" textAnchor="end">
              #{number(rows.at(-1)![0])}
            </text>
          </g>
          <polygon
            points={"0,140 " + path + " " + x(rows.length - 1) + ",140"}
            fill="url(#fade)"
          />
          <polyline
            points={path}
            fill="none"
            stroke="#61e5ee"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <circle
            cx={x(selected)}
            cy={y(values[selected])}
            r="5"
            fill="#61e5ee"
          />
        </svg>
      )}
    </>
  );
}

export function Analytics({ data, fail }: Props) {
  const [scope, filter] = useState(""),
    [pair, match] = useState(""),
    [stats, set] = useState<Stats>();
  const [replay, open] = useState<Stats["recent"][number]>(),
    [frame, step] = useState(0);
  useEffect(() => {
    let active = true;
    api<Stats>("analytics?" + new URLSearchParams({ scope, matchup: pair }))
      .then((s) => {
        if (active) set(s);
      })
      .catch(fail);
    return () => {
      active = false;
    };
  }, [scope, pair]);
  const name = (key: string) => label(key, data.models);
  const scores = [1, 2, 3].map(
    (i) => stats?.series.reduce((n, row) => n + row[i], 0) ?? 0,
  );
  return (
    <main className="report">
      <h1>
        <LineChart />
        Analytics
      </h1>
      <div className="filters">
        <select
          aria-label="Game type"
          value={scope}
          onChange={(e) => {
            filter(e.target.value);
            match("");
          }}
        >
          <option value="">All games</option>
          {["Play", "Training", "Evaluation"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Matchup"
          value={pair}
          onChange={(e) => match(e.target.value)}
        >
          <option value="">All matchups</option>
          {stats?.pairs.map((p) => (
            <option key={p} value={p}>
              {p.split("/").map(name).join(" vs ")}
            </option>
          ))}
        </select>
      </div>
      {stats && !stats.series.length ? (
        <div className="panel pad">
          <h2>No games yet</h2>
          <p>
            Finish a round in Play or run a match in Arena to see results here.
          </p>
        </div>
      ) : (
        stats && (
          <>
            <div className="columns stats">
              <section className="panel pad">
                <div className="totals">
                  {[1, 0, 2].map((i) => (
                    <div key={i} className={"p" + i}>
                      {["Draws", "O wins", "X wins"][i]}
                      <b>{number(scores[i])}</b>
                    </div>
                  ))}
                </div>
                <Trend rows={stats.series} />
              </section>
              <section className="panel pad">
                <h2>Opening moves</h2>
                <p>O win rate by first square</p>
                <div className="heat openings">
                  {positions.map((pos, i) => {
                    const row = stats.openings.find((r) => +r[0] === i),
                      rate = row ? row[2] / row[1] : 0;
                    return (
                      <div
                        key={pos}
                        style={{
                          backgroundColor:
                            "rgba(67,212,214," + (0.04 + rate * 0.4) + ")",
                        }}
                      >
                        {row ? Math.round(rate * 100) + "%" : "–"}
                        <small>{number(row?.[1] || 0)} plays</small>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
            <section className="panel pad recent">
              <h2>Recent games</h2>
              {stats.recent.map((g) => (
                <button
                  key={g.id}
                  onClick={() => {
                    open(g);
                    step(g.moves.length);
                  }}
                >
                  <code>#{g.id}</code>
                  <span>
                    {name(g.o)} vs {name(g.x)}
                  </span>
                  <small>{g.scope}</small>
                  <strong className={"p" + g.winner}>
                    {["Draw", "O wins", "X wins"][g.winner]}
                  </strong>
                  <ChevronRight />
                </button>
              ))}
            </section>
          </>
        )
      )}
      {replay && (
        <div className="overlay" onClick={() => open(undefined)}>
          <section
            role="dialog"
            aria-label="Replay"
            className="panel pad replay"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <h2>Game #{replay.id}</h2>
              <button
                className="icon"
                aria-label="Close"
                onClick={() => open(undefined)}
              >
                <X />
              </button>
            </div>
            <p>
              {name(replay.o)} vs {name(replay.x)}
            </p>
            <Board moves={replay.moves.slice(0, frame).split("").map(Number)} />
            <div className="row">
              <button
                className="icon"
                aria-label="Previous move"
                disabled={!frame}
                onClick={() => step(frame - 1)}
              >
                <ChevronLeft />
              </button>
              Move {frame} / {replay.moves.length}
              <button
                className="icon"
                aria-label="Next move"
                disabled={frame === replay.moves.length}
                onClick={() => step(frame + 1)}
              >
                <ChevronRight />
              </button>
            </div>
            {frame === replay.moves.length &&
              JSON.parse(replay.lesson).map((l: any) => (
                <Lesson key={l.player} lesson={l} />
              ))}
          </section>
        </div>
      )}
    </main>
  );
}
