
import pytest
from fastapi.testclient import TestClient
import playground as server
from qLearning import qLearning
from ticTac import ticTac


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "DATA", tmp_path)
    return TestClient(server.app)


def test_rematch(api):
    seats = [{"kind":"human"},{"kind":"learn"}]
    path = []
    for i in [0,1,4,7]:
        result = api.post("/api/play",json=dict(seats=seats,moves=path+[i])).json()
        path = result["moves"]
    assert path == [0,6,1,2,4,8,7]
    lesson = result["lessons"][0]
    assert result["winner"] == 1 and lesson["after"] == pytest.approx(-22.4)
    assert lesson["preferred"] == 7
    new = api.post("/api/play",json=dict(seats=seats,moves=path[:5])).json()
    assert new["moves"][-1] == 7
    assert api.get("/api/state").json()["models"][0]["games"] == 1


def test_stats_and_freeze(api):
    original = api.get("/api/model/1").json()
    for kind in ["random","frozen","minimax"]:
        data = dict(seats=[dict(kind="random"),dict(kind=kind)], count=100,total=100)
        result = api.post("/api/play",json=data).json()
        assert sum(result["scores"]) == 100
        if kind == "minimax":
            assert result["scores"][1] == 0
    assert original == api.get("/api/model/1").json()
    stats = api.get("/api/analytics?scope=Evaluation").json()
    assert sum(sum(row[1:4]) for row in stats["series"]) == 300
    assert sum(row[1] for row in stats["openings"]) == 300


def test_self_play(api):
    api.post("/api/model",json=dict(name="new",source="blank"))
    opts = dict(seats=[dict(kind="learn",model=i) for i in (1,4)],total=100,count=100)
    result = api.post("/api/play",json=opts).json()
    assert len(result["lessons"]) == 2
    assert [m["games"] for m in result["models"]] == [100,0,0,100]
    assert result["models"][3]["states"] > 0
    assert result["epsilon"] == pytest.approx(.05)


def test_cli_and_seed():
    q = qLearning(.6,.8)
    q.loadTable(server.ROOT/"table.json")
    assert len(q.qTable)==2907 and "100000000" in q.qTable
    q.train(10,ticTac(),2,1)


def test_bad_move(api):
    data = dict(seats=[dict(kind="human"),dict(kind="random")], moves=[1,2,1])
    assert api.post("/api/play",json=data).status_code == 400
    assert api.get("/api/state").json()["scores"] == []


def test_expert_data():
    from pretrain import dataset, pretrain
    from qLearning import SWAP
    rows = dataset()
    assert len(rows) == 4520
    assert sum(len(k.replace("1","").replace("2","")) for k in rows) == 16167
    assert rows["000000000"]["best"] == list(range(9))
    assert rows["100000000"]["best"] == [4]
    assert len(pretrain(True)) == 334
    table = pretrain()
    assert len(table) == len(rows)

    # Exhaust all possible opponent moves against the actual greedy policy.
    def check(key, learner):
        game = ticTac()
        game.board = [list(map(int,key[i:i+3])) for i in (0,3,6)]
        if game.checkWin(False):
            assert game.playerThatWon in (0, learner)
            return
        player = 1 if key.count("0")%2 else 2
        legal = game.emptySpaces()
        if player == learner:
            weights = table[key.translate(SWAP) if learner == 1 else key]
            legal = [max(legal,key=weights.__getitem__)]
        for i in legal:
            check(key[:i]+str(player)+key[i+1:], learner)
    for learner in [1,2]:
        check("000000000", learner)


def test_model_roundtrip_and_settings(api):
    state = api.get('/api/state').json()
    assert [m["states"] for m in state["models"]] == [2907, 334, 4520]
    table = api.get("/api/model/3").json()
    models = api.post("/api/model", json=dict(name="Test", source="import", table=table)).json()
    assert api.get(f"/api/model/{models[-1]['id']}").json() == table
    settings = dict(alpha=.1, win=7, draw=0, loss=-8)
    api.post("/api/settings/4", json=settings)
    clone = api.post("/api/model", json=dict(name="Checkpoint", source=4)).json()[-1]
    assert clone["settings"]["loss"] == -8
    assert api.post("/api/model", json=dict(name="Test", source="blank")).status_code == 409
    assert api.post("/api/model", json=dict(name="Bad", source="import", table={"1":[]})).status_code == 400


def test_step_and_batch(api):
    seats = [dict(kind="minimax"), dict(kind="frozen", model=3)]
    r = api.post("/api/play", json=dict(seats=seats, step=True)).json()
    assert r["winner"] is None and len(r["moves"]) == 1
    assert api.get("/api/analytics").json()["recent"] == []
    end = api.post("/api/play", json=dict(seats=seats, moves=r["moves"], count=20, total=20)).json()
    assert end["scores"] == [20,0,0]
    assert end["models"][2]["games"] == 0
