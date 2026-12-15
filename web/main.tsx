import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Gamepad2,
  Swords,
  ChartNoAxesCombined,
  FlaskConical,
  Volume2,
  VolumeX,
  CircleHelp,
  X,
} from "lucide-react";
import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import { Sky } from "./art";
import { PlayGame, Arena } from "./game";
import { Analytics, Lab } from "./reports";
import { Data, Model, api } from "./api";

declare global {
  interface Window {
    render_game_to_text: () => string;
    advanceTime: (ms: number) => Promise<void>;
  }
}
window.advanceTime = async (ms) => {
  await new Promise((resolve) => setTimeout(resolve, ms));
};
const pages = ["Play", "Arena", "Analytics", "Lab"];
let ctx: AudioContext | undefined;
function App() {
  const [page, go] = useState("Play"),
    [data, set] = useState<Data>(),
    [blocked, busy] = useState(false);
  const [active, choose] = useState(Number(localStorage.getItem("model")) || 1);
  const [help, toggle] = useState(false),
    [error, warn] = useState(""),
    [audio, soundOn] = useState(localStorage.getItem("sound") === "true");
  function sound(n: number, enabled = audio) {
    if (!enabled || !window.AudioContext) return;
    const ac = (ctx ??= new AudioContext());
    const tones = [[440], [523], [392], [523, 659, 784, 1046], [392, 330, 262]][
      n
    ];
    tones.forEach((hz, i) => {
      const osc = ac.createOscillator(),
        gain = ac.createGain(),
        t = ac.currentTime + i * 0.09;
      osc.type = "triangle";
      osc.frequency.value = hz;
      osc.connect(gain);
      gain.connect(ac.destination);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }
  function select(id: number) {
    choose(id);
    localStorage.setItem("model", String(id));
  }
  function fail(e: Error) {
    warn(e.message);
  }
  function refresh(models?: Model[]) {
    if (models) set((d) => ({ ...d!, models }));
    else api<Data>("state").then(set).catch(fail);
  }
  useEffect(() => {
    refresh();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        toggle(false);
        warn("");
      }
      if (
        e.key === "f" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !["INPUT", "SELECT"].includes((e.target as HTMLElement).tagName)
      ) {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.().catch(fail);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const props = data
    ? {
        data,
        model: data.models.find((m) => m.id === active) ?? data.models[0],
        refresh,
        fail,
        busy,
        go,
        sound,
      }
    : null;
  return (
    <>
      <Sky />
      <header>
        <div className="head">
          <div className="brand">
            <svg
              width="43"
              height="32"
              viewBox="0 0 43 32"
              fill="none"
              strokeWidth="5.6"
              strokeLinecap="round"
            >
              <circle cx="12" cy="17" r="9" stroke="#56e5ed" />
              <path d="M25 7L40 25M40 7L25 25" stroke="#ff747c" />
            </svg>
            Gridmind
          </div>
          <nav>
            {[Gamepad2, Swords, ChartNoAxesCombined, FlaskConical].map(
              (Icon, i) => (
                <button
                  key={i}
                  disabled={blocked}
                  className={page === pages[i] ? "active" : ""}
                  onClick={() => {
                    go(pages[i]);
                    warn("");
                  }}
                >
                  <Icon />
                  {pages[i]}
                </button>
              ),
            )}
          </nav>
          <div className="tools">
            <button
              className="icon"
              title={audio ? "Mute sounds" : "Enable sounds"}
              aria-label="Sound"
              aria-pressed={audio}
              onClick={() => {
                soundOn(!audio);
                localStorage.setItem("sound", String(!audio));
                sound(0, !audio);
              }}
            >
              {audio ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              aria-label="Help"
              title="How to play"
              className="icon"
              onClick={() => toggle(true)}
            >
              <CircleHelp />
            </button>
          </div>
        </div>
      </header>
      {error && (
        <button className="error" role="alert" onClick={() => warn("")}>
          {error}
          <X />
        </button>
      )}
      {props &&
        (page === "Play" ? (
          <PlayGame {...props} />
        ) : page === "Arena" ? (
          <Arena {...props} />
        ) : page === "Analytics" ? (
          <Analytics {...props} />
        ) : (
          <Lab {...props} select={select} />
        ))}
      {help && (
        <div className="overlay" onClick={() => toggle(false)}>
          <div
            className="panel pad help"
            role="dialog"
            aria-label="Help"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <h2>How to play</h2>
              <button
                aria-label="Close"
                className="icon"
                onClick={() => toggle(false)}
              >
                <X />
              </button>
            </div>
            <p>
              <b>Play</b> · You’re O. Pick a square and get three in a row.
              Hover to preview the AI’s response scores. Each completed game
              teaches the AI when learning is on. Changing opponents or modes
              clears the board.
            </p>
            <p>
              <b>Arena</b> · Watch bots play or use Turbo to train in batches. O
              goes first. When both learn, O’s settings apply to both. Pause
              before leaving to inspect a run. Leaving ends it.
            </p>
            <p>
              <b>Analytics</b> · Compare results by matchup. Select a game to
              replay it.
            </p>
            <p>
              <b>Lab</b> · Create a fresh model, start with solved openings, or
              copy your AI before training. A frozen model always uses its
              highest-scoring legal move.
            </p>
            <small>Press F to toggle fullscreen. Esc exits fullscreen.</small>
          </div>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
