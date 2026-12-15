"""Generate exact, reproducible training examples without playing past a win."""
from functools import lru_cache
import json
from pathlib import Path

from engine import minimax
from qLearning import SWAP
from ticTac import ticTac


@lru_cache(maxsize=1)
def dataset():
    """One row per decision board. Count legal histories and random-play reach
    probabilities by accumulating parents before expanding the next ply.
    Outcomes are from the current player's perspective under optimal replies.
    """
    rows = {}
    layer = {"000000000": (1, 1.)}
    for ply in range(9):
        player = 1 + ply % 2
        next_layer = {}
        for key, (count, probability) in layer.items():
            game = ticTac()
            game.board = [list(map(int, key[i:i+3])) for i in (0, 3, 6)]
            if game.checkWin(False):
                continue
            legal = game.emptySpaces()
            scores = [None] * 9
            for action in legal:
                child = key[:action] + str(player) + key[action+1:]
                scores[action] = -minimax(child, 3-player)[0]
                n, p = next_layer.get(child, (0, 0.))
                next_layer[child] = n + count, p + probability/len(legal)
            best = max(scores[i] for i in legal)
            rows[key] = dict(player=player, histories=count, random_reach=probability,
                             outcomes=scores, best=[i for i in legal if scores[i] == best])
        layer = next_layer
    return rows


def pretrain(openings=False):
    """Initialize Q-values with solved labels on the default reward scale."""
    targets = {-1: -40, 0: 5, 1: 10, None: 0}
    return {(key if row["player"] == 2 else key.translate(SWAP)):
            [targets[v] for v in row["outcomes"]]
            for key, row in dataset().items()
            if not openings or key.count("0") >= 6}


if __name__ == "__main__":
    path = Path(".gridmind/positions.json")
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(dataset(), indent=2))
    print(f"Wrote {len(dataset()):,} positions to {path}")
