"""Local API and launcher for the Gridmind playground."""
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import threading
import webbrowser
from contextlib import contextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, FiniteFloat
from starlette.middleware.trustedhost import TrustedHostMiddleware

from engine import Seat, Settings, episode, values
from pretrain import dataset, pretrain
from qLearning import normalize_table, qLearning

ROOT = Path(__file__).resolve().parent
DATA = Path(os.getenv("GRIDMIND_DATA", ROOT / ".gridmind"))
app = FastAPI(docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])


def seed():
    return normalize_table(json.loads((ROOT / "table.json").read_text()))


@contextmanager
def database():
    DATA.mkdir(exist_ok=True, parents=True)
    db = sqlite3.connect(DATA / "game.db", timeout=15)
    db.row_factory = sqlite3.Row
    try:
        with db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("""CREATE TABLE IF NOT EXISTS models (
                id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE,
                weights TEXT, states INTEGER, games INTEGER, settings TEXT)""")
            db.execute("""CREATE TABLE IF NOT EXISTS games (
                id INTEGER PRIMARY KEY, scope TEXT, o TEXT, x TEXT, winner INTEGER,
                moves TEXT, reward REAL, epsilon REAL, states INTEGER, lesson TEXT)""")
            if not db.execute("SELECT 1 FROM models LIMIT 1").fetchone():
                for name, table in [("Q-Learner", seed()), ("Openings", pretrain(True)),
                                    ("Expert", pretrain())]:
                    db.execute("INSERT INTO models VALUES (NULL,?,?,?,?,?)",
                               (name, json.dumps(table), len(table), 0, Settings().model_dump_json()))
            yield db
    finally:
        db.close()


def model(db, ident):
    row = db.execute("SELECT * FROM models WHERE id=?", (ident,)).fetchone()
    if row is None:
        raise HTTPException(404, "Unknown model")
    return row


def catalog(db):
    return [dict(id=r["id"], name=r["name"], states=r["states"], games=r["games"],
                 settings=json.loads(r["settings"]))
            for r in db.execute("SELECT id,name,states,games,settings FROM models ORDER BY id")]


@app.get("/api/state")
def state():
    with database() as db:
        return dict(models=catalog(db), scores=[list(row) for row in db.execute(
            "SELECT x,winner,count(*) FROM games WHERE scope='Play' GROUP BY x,winner")])


@app.get("/api/model/{ident}")
def export(ident: int):
    with database() as db:
        return json.loads(model(db, ident)["weights"])


@app.get("/api/positions")
def positions():
    return dataset()


class NewModel(BaseModel):
    name: str = Field(min_length=1, max_length=30)
    source: int | Literal["blank", "seed", "import", "openings", "solved"]
    table: dict[str, list[FiniteFloat]] | None = None


@app.post("/api/model")
def create(request: NewModel):
    name = request.name.strip()
    if not name:
        raise HTTPException(400, "Give the model a name")
    with database() as db:
        games, settings = 0, Settings().model_dump_json()
        if isinstance(request.source, int):
            row = model(db, request.source)
            table = json.loads(row["weights"])
            games, settings = row["games"], row["settings"]
        elif request.source in ("openings", "solved"):
            table = pretrain(request.source == "openings")
        elif request.source == "import":
            table = request.table
            if table is None or any(len(k) != 9 or set(k) - set("012") or len(v) != 9
                                    or abs(k.count("1") - k.count("2")) > 1
                                    or any(abs(n) > 1e6 for n in v) for k, v in table.items()):
                raise HTTPException(400, "Invalid Q-table")
            table = normalize_table(table)
        else:
            table = seed() if request.source == "seed" else {}
        try:
            db.execute("INSERT INTO models VALUES(NULL,?,?,?,?,?)",
                       (name, json.dumps(table), len(table), games, settings))
        except sqlite3.IntegrityError:
            raise HTTPException(409, "Choose a unique model name")
        return catalog(db)


@app.post("/api/settings/{ident}")
def configure(ident: int, settings: Settings):
    with database() as db:
        model(db, ident)
        db.execute("UPDATE models SET settings=? WHERE id=?", (settings.model_dump_json(), ident))
        return catalog(db)


def label(seat):
    if seat.kind in ("learn", "frozen"):
        return f"{seat.kind}:{seat.model}"
    return seat.kind


class Round(BaseModel):
    seats: tuple[Seat, Seat]
    moves: list[int] = Field(default_factory=list, max_length=9)
    count: int = Field(1, ge=1, le=250)
    offset: int = Field(0, ge=0)
    total: int = Field(1, ge=1, le=100000)
    step: bool = False
    config: int = 1


@app.post("/api/play")
def play(req: Round):
    o, x = req.seats
    human = o.kind == "human"
    if (x.kind == "human" or req.offset + req.count > req.total or
            (human and (len(req.moves) % 2 != 1 or req.total != 1)) or
            (req.step and req.count > 1)):
        raise HTTPException(400, "Invalid round settings")
    scope = "Play" if human else "Training" if "learn" in (o.kind, x.kind) else "Evaluation"
    with database() as db:
        config = Settings.model_validate_json(model(db, req.config)["settings"])
        models = {}
        learners = {s.model for s in req.seats if s.kind == "learn"}
        if any(s.kind == "frozen" and s.model in learners for s in req.seats):
            raise HTTPException(400, "Duplicate the model in Lab to keep one copy frozen")
        for ident in {s.model for s in req.seats if s.kind in ("learn", "frozen")}:
            q = qLearning(config.alpha, config.gamma)
            q.qTable = json.loads(model(db, ident)["weights"])
            models[ident] = q
        scores = [0, 0, 0]
        for i in range(req.count):
            progress = (req.offset + i) / max(req.total - 1, 1)
            eps = config.exploration + progress * (config.minimum - config.exploration)
            eps = eps if scope == "Training" else 0
            try:
                result = episode(req.seats, models, config, req.moves if i == 0 else [], req.step, eps)
            except ValueError as err:
                raise HTTPException(400, str(err))
            outcome = result["winner"]
            if outcome is None:
                break
            scores[outcome] += 1
            reward = config.draw if not outcome else config.win if outcome == 2 else config.loss
            states = len(models[x.model].qTable) if x.kind in ("learn","frozen") else None
            db.execute("INSERT INTO games VALUES(NULL,?,?,?,?,?,?,?,?,?)",
                       (scope, label(o), label(x), outcome, "".join(map(str, result["moves"])),
                        reward, eps, states, json.dumps(result["lessons"])))
        if sum(scores):
            for ident in learners:
                table = models[ident].qTable
                db.execute("UPDATE models SET weights=?,states=?,games=games+? WHERE id=?",
                           (json.dumps(table), len(table), sum(scores), ident))
        return dict(**result, epsilon=eps, scores=scores, models=catalog(db))


@app.get("/api/analytics")
def analytics(scope: str = "", matchup: str = ""):
    with database() as db:
        pairs = [r[0] for r in db.execute(
            "SELECT DISTINCT o||'/'||x FROM games WHERE (?='' OR scope=?)", (scope, scope))]
        where = " WHERE (?='' OR scope=?) AND (?='' OR o||'/'||x=?)"
        args = (scope, scope, matchup, matchup)
        # Group by sequential blocks to keep even long experiments cheap to plot.
        n = db.execute("SELECT count(*) FROM games"+where, args).fetchone()[0]
        block = max(1, (n + 99)//100)
        series = [list(r) for r in db.execute("""
            SELECT max(seq),sum(winner=0),sum(winner=1),sum(winner=2),
                avg(reward),avg(epsilon),max(states) FROM
            (SELECT row_number() OVER(ORDER BY id) AS seq,winner,reward,epsilon,states
             FROM games""" + where + ") GROUP BY (seq-1)/? ORDER BY max(seq)", (*args,block))]
        openings = [list(r) for r in db.execute("""
            SELECT substr(moves,1,1),count(*),sum(winner=1) FROM games""" + where +
            " GROUP BY substr(moves,1,1)", args)]
        recent = [dict(r) for r in db.execute("SELECT * FROM games"+where+
                                              " ORDER BY id DESC LIMIT 50", args)]
        return dict(pairs=pairs, series=series, openings=openings, recent=recent)


if (ROOT / "dist").exists():
    app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="static")


def launch():
    import uvicorn
    if not (ROOT / "node_modules").exists():
        subprocess.run(["npm", "ci"], cwd=ROOT, check=True)
    index = ROOT / "dist/index.html"
    sources = [ROOT/"index.html", ROOT/"package-lock.json", *list((ROOT/"web").rglob("*"))]
    if not index.exists() or any(f.stat().st_mtime > index.stat().st_mtime for f in sources):
        subprocess.run(["npm", "run", "build"], cwd=ROOT, check=True)
        if not any(getattr(r, "name", "") == "static" for r in app.routes):
            app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="static")
    port = int(os.getenv("GRIDMIND_PORT", "8765"))
    if not os.getenv("GRIDMIND_HEADLESS"):
        threading.Timer(.8, webbrowser.open, args=[f"http://127.0.0.1:{port}"]).start()
    uvicorn.run(app, host="127.0.0.1", port=port)
