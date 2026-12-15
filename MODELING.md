# How the bots think

Play **Expert (fixed)** against itself in Arena. Try ten games and open two replays in Analytics. Both games should end in a draw, with every mark in exactly the same place at every turn.

Now replace O with **Random bot**. The same Expert weights produce different games. What changed?

- [Why frozen bots repeat games](#why-frozen-bots-repeat-games)
- [Learn from a loss](#learn-from-a-loss)
- [How Minimax solves the board](#how-minimax-solves-the-board)
- [How the starting models are built](#how-the-starting-models-are-built)
- [Compare training strategies](#compare-training-strategies)
- [Reproduce the benchmarks](#reproduce-the-benchmarks)

## Why frozen bots repeat games

A **state** is the board at a decision point. An **action** is an empty square. A **Q-table** stores nine scores per board. A **policy** is the rule that turns those scores into a move. The heatmap in Play shows the scores the AI considered, with the chosen move outlined. Higher scores mean more expected reward. A score of +5 does not mean a 50% chance of winning.

Gridmind numbers squares from left to right, starting at zero. Consider X's reply when O opens in the center.

```text
Square indices       Board            Expert scores for X

 0 | 1 | 2          . | . | .          +5 | −40 |  +5
 3 | 4 | 5          . | O | .         −40 |  O  | −40
 6 | 7 | 8          . | . | .          +5 | −40 |  +5
```

All four corners can secure a draw against perfect play. The two strongest bots handle this tie differently.

- **Expert (fixed)** scans empty squares in ascending order and keeps the first maximum. It takes square **0**.
- **Minimax** maximizes a pair of values, the outcome and then the square index. It takes square **8**.
- If O opens at **0** instead, **4** is the only drawing reply. Both bots take it.

Freezing prevents updates to the table. Gridmind also uses a **deterministic greedy policy** for frozen models. Given the same state, scores and tie rule, the bot always chooses the same move. Two such opponents starting from an empty board visit the same sequence every time. A random opponent changes which states the frozen bot sees.

| Mode | How moves are selected | What happens to the weights |
| --- | --- | --- |
| Play with learning on | Highest legal Q-value | Updated when the round ends |
| Arena learner | Epsilon-greedy | Updated after each completed game |
| Fixed model | Highest legal Q-value | Unchanged |
| Random bot | Uniformly random legal square | No table |
| Minimax | Best outcome under optimal replies | Uses a search cache |

**Exploitation** means choosing a highest-scoring action. **Exploration** means occasionally trying another action to gather experience. In Arena the learner draws a random legal move with probability ε, otherwise it exploits. The random draw can land on the greedy move too. With four legal moves, one best move and ε = 0.2, the best move is selected 85% of the time.

Freezing and randomness are independent design choices. A policy could sample only tied best moves or use softmax to give higher-scoring moves more probability. Those are alternatives for future experiments. The current fixed bots use neither.

## Learn from a loss

Create **Original Q-Learner** in Lab. In Play leave **Learn from play** on. As O, choose squares **0, 1, 4, 7** in that order. The agent replies at **6, 2, 8**. Just before X makes its last decision, the board looks like this.

```text
 O | O | X
 . | O | .
 X | . | .
```

The bundled table scores square 8 at **+4.00** and square 7 at **+3.21**. X chooses 8. O takes 7 and wins the middle column. Why does X get penalized for a move O made?

A transition for X starts just before X chooses a square and ends at X's next decision or the end of the game. It includes O's reply. Gridmind records each learner's decisions and applies updates in chronological order once the game finishes. A learner that loses on its opponent's move still gets a terminal update. Abandoning the round discards its pending decisions.

### The Q-learning update

```text
target = reward                                      if the game ended
target = reward + γ × max Q(next state, legal move)  otherwise
new Q  = old Q + α × (target − old Q)
```

The maximum considers only empty squares. It uses the best available next move even if the learner actually explored. This is the off-policy part of Q-learning.

| Lab control | Default | Effect |
| --- | --- | --- |
| Learning rate α | 0.60 | Move 60% of the way from the old score to the target |
| Discount factor γ | 0.80 | Give less weight to rewards further in the future |
| Initial / minimum exploration ε | 0.90 / 0.05 | Decrease exploration linearly over an Arena training run |
| Win / draw / loss | +10 / +5 / −40 | Reward from each learner's perspective. Ongoing play earns 0 |

The game ended, so there is no future value. Only the last move's score in this position changes.

```text
Q(board, 8) = 4.00 + 0.60 × (−40 − 4.00) = −22.40
Q(board, 7) ≈ 3.21
```

Select **Rematch** and repeat **0, 1, 4**. This time X blocks at **7**. O can still win at **8** on the diagonal. The center move created a **fork**, two threats that X cannot block in one turn. Minimax labels every reply here as a loss. The Q-learner has learned to avoid one losing move. Avoiding the fork requires a different decision earlier in the game.

In Arena the next game uses the updated table even in Turbo. Watch saves on a completed round, Fast commits up to 5 games per batch, and Turbo commits up to 250. **View results** opens the history and ends the run. It has no role in the update equation.

## How Minimax solves the board

Minimax evaluates a move by assuming that each player makes the best possible reply. From the root player's perspective, their turns maximize the outcome and the opponent's turns minimize it. The search stops immediately at a win or full board.

Try board key `110020000`. X is to move.

```text
 O | O | .           X's options
 . | X | .           ├─ 2       → blocks the top row → draw with best play
 . | . | .           └─ 3,5–8   → O takes 2          → loss
```

The search gives a win **+1**, a draw **0** and a loss **−1**. It does not assign extra points for winning faster. Gridmind uses a compact form called **Negamax**. A winning outcome for one player is a losing outcome for the other, so switching perspectives flips the sign.

```text
value(board, player) = max over legal moves of −value(child, opponent)
```

At a terminal board the player who would move next has either just lost or drawn. The recursive search returns −1 or 0 there. Negating these values as it returns up the tree puts each score in the current player's perspective. The [solver](engine.py) caches results by board and player, so different move orders that reach the same position can reuse a calculation.

The sign flip works on the symmetric **−1, 0, +1** search scores. The asymmetric **−40, +5, +10** rewards enter later, when building the Q-table.

## How the starting models are built

| Starting point | Initial board rows | Source |
| --- | ---: | --- |
| Blank | 0 | Unseen moves start at zero. A greedy tie goes to the first legal square. |
| Openings | 334 | Solved decisions before turns 1 through 4 |
| Original Q-Learner | 2,907 | Bundled historical table with player labels normalized on load |
| Expert | 4,520 | Every reachable board where a move remains and nobody has won |

[The generator](pretrain.py) expands legal games one turn at a time, stops at terminal boards, and combines identical positions. It retains rotations and reflections as separate board orientations. This gives **4,520 decision boards and 16,167 legal board–move pairs**.

For each legal move the generator solves the resulting position, flips the outcome into the mover's perspective, and maps loss, draw and win to −40, +5 and +10. It writes these scores directly into Expert's table. The ordering preserves optimal choices. The initial scores encode solved outcomes, with no discount for how long a win takes. Expert can play entirely by lookup.

**Training against Minimax** is a different experiment. A blank learner sees only the positions its games visit, gets rewards and updates its own table. It never receives the solver's full list of answers. A strong deterministic opponent can expose a learner to a narrow range of replies.

### Inspect the data

Run `python3 pretrain.py` from the project root or download the labeled moves from Lab. The generated `.gridmind/positions.json` uses nine-digit keys with 0 for empty, 1 for O and 2 for X. This is the center-opening record, formatted for readability.

```json
{
  "000010000": {
    "player": 2,
    "histories": 1,
    "random_reach": 0.1111111111111111,
    "outcomes": [0, -1, 0, -1, null, -1, 0, -1, 0],
    "best": [0, 2, 6, 8]
  }
}
```

Here one legal history reaches the board. With uniform random play, the chance of reaching it is 1/9. These probabilities assume uniform random play. An occupied square has a null outcome.

Lab's **Export** produces a different JSON format for importing weights. Each key maps directly to nine scores. For either seat the learner is encoded as 2 and its opponent as 1. When O learns, [the engine](engine.py) swaps the player digits while keeping square indices unchanged. An occupied square's stored score is ignored. The [loader](qLearning.py) also converts reversed legacy rows in memory, preserving the bundled file.

## Compare training strategies

1. **Prepare separate models.** Create three blank models in Lab and one Openings model. Give them distinct names so Analytics can separate them. Use the same settings and game budget for each.
2. **Train with X as the learner.** Give the blank models Random bot, Minimax and self-play opponents respectively. For self-play, select the same learning model in both seats. Train Openings against Random bot to isolate the effect of pretraining. O moves first and supplies the settings when both sides learn.
3. **Keep checkpoints.** Copy a model in Lab before further training. Calling a seat fixed freezes it for that matchup. A separate copy preserves its weights across later training runs.
4. **Evaluate separately.** Use the fixed copy as X against Random bot for 10,000 games. Compare X's loss rate, draws and wins under **Analytics → Evaluation** with the matchup filter. Swap seats for a separate first-player measurement. The opening heatmap always describes O.
5. **Probe weaknesses.** Try a fixed matchup against Minimax. A loss gives a specific counterexample to replay. One draw against a deterministic opponent cannot establish perfect play. To measure variability, repeat training from fresh models and compare across runs.

A training win rate mixes the effects of changing weights and decreasing exploration. Fixed evaluation separates the two. A model may excel against its training opponent but struggle against unfamiliar openings, an example of distribution shift. The **Known states** count measures table coverage. Use match results to assess playing strength.

## Reproduce the benchmarks

These results use the initial models as X, moving second against uniform random O. Each evaluation starts with Python's random seed 42 and runs 10,000 games with learning off. The figures describe this matchup and tie rule.

| Initial X model | X wins | Draws | X losses |
| --- | ---: | ---: | ---: |
| Blank | 44.0% | 3.7% | 52.3% |
| Openings | 48.6% | 10.9% | 40.5% |
| Original Q-Learner | 70.1% | 15.3% | 14.6% |
| Expert | 80.6% | 19.4% | 0.0% |

Run this from the project root after [setup](QUICKSTART.md). It reads the initial weights without changing your models or history.

```sh
python3 - <<'PY'
import random
from pretrain import pretrain
from qLearning import qLearning
from ticTac import ticTac

original = qLearning(0.6, 0.8)
original.loadTable("table.json")
for name, table in [
    ("Blank", {}),
    ("Openings", pretrain(openings=True)),
    ("Original Q-Learner", original.qTable),
    ("Expert", pretrain()),
]:
    random.seed(42)
    agent = qLearning(0.6, 0.8)
    agent.qTable = table
    print(name)
    agent.test(10000, ticTac(), 2, 1)
PY
```

The stronger check for Expert is [the exhaustive test](tests/test_game.py). It tries every legal opponent continuation against the original Expert greedy policy from both seats. That verifies the policy can always avoid defeat. Further Q-learning can change those scores, so keep an untouched copy for benchmarking.
