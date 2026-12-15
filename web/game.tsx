import { useState, useEffect } from "react";
import {
  Activity,
  BrainCircuit,
  ChevronDown,
  CircleHelp,
  Cpu,
  History,
  RotateCcw,
  Sparkles,
  Trophy,
  StepForward,
  Play,
  Pause,
  Square,
  ArrowRight,
  Eye,
  Zap,
  Gauge,
} from "lucide-react";
import { Bot } from "./art";
import {
  api,
  Data,
  Model,
  Result,
  positions,
  number,
  signed,
  label,
  seat,
} from "./api";

export type Props = {
  data: Data;
  model: Model;
  refresh: (models?: Model[]) => void;
  fail: (e: Error) => void;
  busy: (b: boolean) => void;
  go: (page: string) => void;
  sound: (n: number) => void;
};
const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
export const cells = (moves: number[]) =>
  positions.map((_, i) => (moves.includes(i) ? 1 + (moves.indexOf(i) % 2) : 0));
export function Mark({ player }: { player: number }) {
  return (
    <svg
      className={"mark p" + player}
      aria-hidden="true"
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="14"
      strokeLinecap="round"
    >
      {player === 1 ? (
        <circle cx="50" cy="50" r="36" pathLength="1" />
      ) : (
        <>
          <path d="M18 18L82 82" pathLength="1" />
          <path d="M82 18L18 82" pathLength="1" />
        </>
      )}
    </svg>
  );
}
export function Board({
  moves,
  onMove,
  hover,
}: {
  moves: number[];
  onMove?: (i: number) => void;
  hover?: (i: number) => void;
}) {
  const b = cells(moves),
    win = lines.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d]);
  const coord = (i: number) => 16.67 + i * 33.33;
  return (
    <div className="board" onMouseLeave={() => hover?.(4)}>
      {b.map((player, i) => (
        <button
          key={i}
          className={"tile " + (win?.includes(i) ? "won p" + player : "")}
          disabled={!onMove || !!player}
          aria-label={
            positions[i] + (player ? (player === 1 ? " O" : " X") : "")
          }
          onClick={() => onMove?.(i)}
          onMouseEnter={() => hover?.(i)}
          onFocus={() => hover?.(i)}
        >
          {player ? (
            <Mark player={player} />
          ) : (
            <span className="ghost">
              <Mark player={1} />
            </span>
          )}
        </button>
      ))}
      {win && (
        <svg className={"strike p" + b[win[0]]} viewBox="0 0 100 100">
          <line
            x1={coord(win[0] % 3)}
            x2={coord(win[2] % 3)}
            y1={coord(Math.floor(win[0] / 3))}
            y2={coord(Math.floor(win[2] / 3))}
            pathLength="1"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}
function Score({ scores, o, x }: { scores: number[]; o: string; x: string }) {
  return (
    <div className="score">
      <div className="p1">
        <Mark player={1} />
        <span>{o}</span>
        <b>{number(scores[1])}</b>
      </div>
      <div className="ties">
        <span>Draws</span>
        <b>{number(scores[0])}</b>
      </div>
      <div className="p2">
        <b>{number(scores[2])}</b>
        <span>{x}</span>
        <Mark player={2} />
      </div>
    </div>
  );
}
export function Options({ models }: { models: Model[] }) {
  return (
    <>
      <optgroup label="Learning">
        {models.map((m) => (
          <option key={m.id} value={"learn:" + m.id}>
            {m.name}
          </option>
        ))}
      </optgroup>
      <optgroup label="Frozen">
        {models.map((m) => (
          <option key={m.id} value={"frozen:" + m.id}>
            {m.name} (fixed)
          </option>
        ))}
      </optgroup>
      <optgroup label="Bots">
        <option value="random">Random bot</option>
        <option value="minimax">Minimax</option>
      </optgroup>
    </>
  );
}
export function Lesson({ lesson: l }: { lesson: Result["lessons"][number] }) {
  return (
    <div className="lesson">
      <div className="row">
        <strong>
          <Sparkles /> {l.player === 2 ? "X" : "O"} learned
        </strong>
        <span>
          Reward {l.reward > 0 ? "+" : ""}
          {l.reward}
        </span>
      </div>
      <div className="row">
        {positions[l.action]}
        <code>
          {signed(l.before)} → {signed(l.after)}
        </code>
      </div>
      <small>
        {l.action === l.preferred ? "Still prefers " : "Now prefers "}
        {positions[l.preferred].toLowerCase()} in that position.
      </small>
    </div>
  );
}
function Heat({
  view,
  preview,
  moves,
}: {
  view: Result["view"];
  preview: number;
  moves: number[];
}) {
  const scores = view?.values || [];
  const b = cells(
    view?.action === -1
      ? [preview]
      : moves.slice(0, moves.length - (moves.length % 2 ? 2 : 1)),
  );
  return (
    <div className="heat">
      {positions.map((p, i) => {
        const n = scores[i];
        const selected = i === view?.action;
        return (
          <div
            key={p}
            title={p + (selected ? " · Chosen" : "")}
            className={selected ? "chosen" : ""}
            style={
              n != null
                ? {
                    backgroundColor:
                      n === 0
                        ? ""
                        : (n > 0 ? "rgba(47,210,167," : "rgba(255,96,107,") +
                          (0.09 + Math.min(Math.abs(n) / 32, 0.36)) +
                          ")",
                    color: n === 0 ? "" : n > 0 ? "#7af7d2" : "#ff999e",
                  }
                : {}
            }
          >
            {n != null ? signed(n) : b[i] ? <Mark player={b[i]} /> : "–"}
          </div>
        );
      })}
    </div>
  );
}

export function PlayGame({
  data,
  model,
  refresh,
  busy,
  fail,
  go,
  sound,
}: Props) {
  const [op, setOp] = useState("learn:" + model.id),
    [result, set] = useState<Result | null>(null);
  const [pending, wait] = useState<number[]>([]),
    [preview, hover] = useState(4);
  const [table, load] = useState<Record<string, number[]>>({});
  const [info, show] = useState(false);
  const id = seat(op).model,
    bot = data.models.find((m) => m.id === id)!,
    usesModel = op.includes(":"),
    learn = op.startsWith("learn");
  useEffect(() => {
    load({});
    if (!usesModel) return;
    let active = true;
    api<Record<string, number[]>>("model/" + id)
      .then((t) => {
        if (active) load(t);
      })
      .catch(fail);
    return () => {
      active = false;
    };
  }, [id, usesModel, bot.games]);
  const moves = pending.length ? pending : result?.moves || [];
  const over = result?.winner != null;
  const scores = [0, 0, 0];
  for (const [k, w, n] of data.scores) if (k === op) scores[w] = n;
  const reset = () => {
    set(null);
    hover(4);
  };
  const change = (value: string) => {
    reset();
    setOp(value);
  };
  const move = async (i: number) => {
    if (pending.length || over || moves.includes(i)) return;
    const next = [...moves, i];
    wait(next);
    busy(true);
    sound(1);
    try {
      const [r] = await Promise.all([
        api<Result>("play", {
          seats: [{ kind: "human" }, seat(op)],
          moves: next,
          config: id,
        }),
        new Promise((resolve) => setTimeout(resolve, 375)),
      ]);
      set(r);
      sound(r.winner === null ? 2 : r.winner === 1 ? 3 : 4);
      if (r.winner !== null) refresh();
    } catch (e) {
      fail(e as Error);
    } finally {
      wait([]);
      busy(false);
    }
  };
  const opening =
    table["0".repeat(preview) + "1" + "0".repeat(8 - preview)] ||
    Array(9).fill(0);
  const view = result?.view || {
    player: 2,
    action: -1,
    values: opening.map((n, i) => (i === preview ? null : n)),
  };
  const status = over
    ? ["Draw", "You win!", "AI wins"][result.winner!]
    : pending.length
      ? "AI thinking…"
      : "Your turn";
  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: "Play",
        status,
        op,
        moves,
        board: cells(moves),
        scores,
        coordinates: "0–8 row major from top left, 1 O, 2 X, scores draw/O/X",
        view: usesModel ? view : null,
      });
  });
  return (
    <main className="workspace">
      <section className="game">
        <Score o="You" x="AI" scores={scores} />
        <div className="status row">
          <span className="round">
            ROUND{" "}
            {String(scores.reduce((a, b) => a + b) + (over ? 0 : 1)).padStart(
              2,
              "0",
            )}
          </span>
          <strong
            aria-live="polite"
            className={pending.length || result?.winner === 2 ? "p2" : "p1"}
          >
            {over ? <Trophy /> : <i />}
            {status}
          </strong>
          <button
            className="icon"
            title="Recent games"
            aria-label="Recent games"
            onClick={() => go("Analytics")}
            disabled={!!pending.length}
          >
            <History />
          </button>
        </div>
        <Board
          moves={moves}
          onMove={over || pending.length ? undefined : move}
          hover={hover}
        />
        <button
          className={"new " + (over ? "primary" : "secondary")}
          disabled={!!pending.length}
          onClick={() => {
            reset();
            sound(1);
          }}
        >
          <RotateCcw />
          {over ? "Rematch" : "New round"}
        </button>
      </section>
      <aside className="panel brain">
        <div className="banner">
          <div>
            <span className="eyebrow">OPPONENT</span>
            <label className="opponent">
              {usesModel ? bot.name : label(op, data.models)} <ChevronDown />
              <select
                aria-label="Opponent"
                disabled={!!pending.length}
                value={op}
                onChange={(e) => change(e.target.value)}
              >
                <Options models={data.models} />
              </select>
            </label>
          </div>
          <Bot />
        </div>
        {usesModel ? (
          <>
            <div className="pad">
              <div className="row">
                <strong>
                  <BrainCircuit className="purple" />
                  Learn from play
                </strong>
                <button
                  role="switch"
                  aria-label="Learn from play"
                  aria-checked={learn}
                  className="switch"
                  disabled={!!pending.length}
                  onClick={() => change((learn ? "frozen:" : "learn:") + id)}
                />
              </div>
              <div className="metrics">
                <div>
                  <span>Games learned</span>
                  <b>{number(bot.games)}</b>
                </div>
                <div>
                  <span>Known states</span>
                  <b>{number(bot.states)}</b>
                </div>
              </div>
            </div>
            <div className="pad lower">
              <div className="row">
                <strong>
                  <Activity className="purple" />
                  Move values{" "}
                  <button
                    aria-label="About move values"
                    onClick={() => show(!info)}
                    className="tiny"
                  >
                    <CircleHelp />
                  </button>
                </strong>
                <span className="live">
                  {result?.view ? "LAST MOVE" : "PREVIEW"}
                </span>
              </div>
              {info && (
                <p>
                  These are Q-values, the AI’s estimated future rewards. Higher
                  scores are better. The outlined square is its choice. Preview
                  an opening by hovering over a square.
                </p>
              )}
              <Heat view={view} moves={result?.moves || []} preview={preview} />
              <div className="legend">
                <span>
                  <i />
                  Positive
                </span>
                <span>
                  <i />
                  Negative
                </span>
                <span>
                  <i />
                  Chosen
                </span>
              </div>
              {result?.lessons.length ? (
                <Lesson lesson={result.lessons[0]} />
              ) : (
                <p className="caption">
                  {result?.view
                    ? "AI picked " + positions[view.action].toLowerCase() + "."
                    : "If you open at " +
                      positions[preview].toLowerCase() +
                      "."}
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="pad">
            <strong>
              <Cpu />
              {op === "minimax" ? "Perfect play" : "Random play"}
            </strong>
            <p>
              {op === "minimax"
                ? "Minimax checks every continuation and picks an optimal move. Try to hold it to a draw."
                : "Every free square is equally likely. Try your luck!"}
            </p>
            <p>Choose a learning opponent above to see its move values.</p>
          </div>
        )}
      </aside>
    </main>
  );
}

export function Arena({ data, model, refresh, fail, busy, go }: Props) {
  const [o, setO] = useState("random"),
    [x, setX] = useState("learn:" + model.id);
  const [total, setTotal] = useState(1000),
    [speed, setSpeed] = useState(0);
  const [scores, score] = useState([0, 0, 0]),
    [round, set] = useState<Result | null>(null);
  const [running, run] = useState(false),
    [working, work] = useState(false);
  const done = scores.reduce((a, b) => a + b),
    finished = done === total;
  const locked = running || working,
    started = !!round && !finished;
  const cfg = o.startsWith("learn")
    ? seat(o).model
    : x.includes(":")
      ? seat(x).model
      : model.id;
  const tick = async (single = false) => {
    if (working) return;
    work(true);
    busy(true);
    try {
      const step = single || speed === 0;
      const r = await api<Result>("play", {
        seats: [seat(o), seat(x)],
        total,
        offset: done,
        count: step ? 1 : Math.min(speed === 1 ? 5 : 250, total - done),
        step,
        moves: round?.winner === null ? round.moves : [],
        config: cfg,
      });
      set(r);
      score(scores.map((n, i) => n + r.scores[i]));
      refresh(r.models);
      if (done + r.scores.reduce((a, b) => a + b) === total) run(false);
    } catch (e) {
      fail(e as Error);
      run(false);
    } finally {
      work(false);
      busy(false);
    }
  };
  useEffect(() => {
    if (!running || working || finished) return;
    const t = setTimeout(
      () => tick(),
      speed === 0
        ? round && round.winner !== null
          ? 900
          : 345
        : speed === 1
          ? 100
          : 5,
    );
    return () => clearTimeout(t);
  }, [running, working, speed, round]);
  const reset = () => {
    run(false);
    set(null);
    score([0, 0, 0]);
  };
  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: "Arena",
        running,
        o,
        x,
        total,
        done,
        scores,
        moves: round?.moves || [],
        coordinates: "0–8 row major from top left",
      });
  });
  const cfgModel = data.models.find((m) => m.id === cfg)!;
  const learning = [o, x].some((k) => k.startsWith("learn"));
  return (
    <main className="workspace">
      <section className="game sim">
        <Score
          scores={scores}
          o={label(o, data.models)}
          x={label(x, data.models)}
        />
        <div className="status row">
          <span className="round">
            GAME{" "}
            {number(Math.min(total, done + (round?.winner != null ? 0 : 1)))}
          </span>
          <strong>
            {finished
              ? "Complete"
              : round?.winner != null
                ? ["Draw", "O wins", "X wins"][round.winner]
                : running
                  ? "Playing"
                  : round
                    ? "Paused"
                    : "Ready"}
          </strong>
          <Activity className="purple" />
        </div>
        <Board moves={round?.moves || []} />
        <div className="row bartext">
          <span>
            {number(done)} of {number(total || 0)} games
          </span>
          <span>{total ? Math.floor((done / total) * 100) : 0}%</span>
        </div>
        <progress value={done} max={total || 1} />
        {done > 0 && (
          <div className="breakdown" aria-label="Outcome percentages">
            {[1, 0, 2].map((i) => (
              <span className={"p" + i} key={i}>
                {["Draws", "O wins", "X wins"][i]}{" "}
                {((100 * scores[i]) / done).toFixed(1)}%
              </span>
            ))}
          </div>
        )}
      </section>
      <aside className="panel pad controls">
        <h2>
          <Cpu />
          Bot arena
        </h2>
        {(
          [
            ["O", o, setO],
            ["X", x, setX],
          ] as const
        ).map(([name, key, setKey]) => (
          <label key={name}>
            Player {name}
            <select
              value={key}
              disabled={locked || started}
              onChange={(e) => {
                reset();
                setKey(e.target.value);
              }}
            >
              <Options models={data.models} />
            </select>
          </label>
        ))}
        <label>
          Number of games
          <input
            type="number"
            value={total || ""}
            min="1"
            max="100000"
            disabled={locked || started}
            onChange={(e) => {
              reset();
              setTotal(+e.target.value);
            }}
          />
        </label>
        <label>Playback speed</label>
        <div className="tabs">
          {[Eye, Gauge, Zap].map((Icon, i) => (
            <button
              key={i}
              className={i === speed ? "active" : ""}
              onClick={() => setSpeed(i)}
            >
              <Icon />
              {["Watch", "Fast", "Turbo"][i]}
            </button>
          ))}
        </div>
        <p>
          {learning
            ? "Training with " +
              cfgModel.name +
              " settings · Exploration " +
              Math.round(
                (round?.epsilon ?? cfgModel.settings.exploration) * 100,
              ) +
              "%"
            : "Evaluation · Learning off"}
        </p>
        <div className="actions">
          <button
            className="primary"
            disabled={
              !Number.isInteger(total) ||
              total < 1 ||
              total > 100000 ||
              (!running && working)
            }
            onClick={() => {
              if (finished) reset();
              run(!running);
            }}
          >
            {running ? (
              <>
                <Pause />
                Pause
              </>
            ) : (
              <>
                <Play />
                {finished ? "Run again" : started ? "Resume" : "Start"}
              </>
            )}
          </button>
          <button
            className="secondary"
            aria-label="Step"
            title="Step"
            disabled={
              locked ||
              finished ||
              !Number.isInteger(total) ||
              total < 1 ||
              total > 100000
            }
            onClick={() => tick(true)}
          >
            <StepForward />
          </button>
          <button
            className="secondary"
            aria-label="Stop and reset"
            title="Stop and reset"
            disabled={working}
            onClick={reset}
          >
            <Square />
          </button>
        </div>
        <button
          className="link"
          disabled={working}
          onClick={() => go("Analytics")}
        >
          View results <ArrowRight />
        </button>
      </aside>
    </main>
  );
}
