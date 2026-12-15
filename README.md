# Gridmind · Tic-Tac-Toe RL

A local reinforcement learning playground by Nick Vaughn ([@EngineerNV](https://github.com/EngineerNV)). Play against a Q-learning agent, watch bots train, and replay how a mistake changed an agent's next decision.

[Quick start](QUICKSTART.md) · [How the bots think](MODELING.md) · [Run a controlled experiment](MODELING.md#compare-training-strategies) · [Reproduce the benchmarks](MODELING.md#reproduce-the-benchmarks)

![A learned block after a human victory](screenshots/gridmind.png)

## Run locally

Use Python 3.10+ and Node.js 22+ with npm. In the repository root, run

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 main.py -gui
```

On first launch the app installs the locked frontend dependencies, builds the interface, and opens [Gridmind](http://127.0.0.1:8765). Stop it with Ctrl+C. Set `GRIDMIND_PORT` to change the port, `GRIDMIND_HEADLESS=1` to skip opening the browser, or `GRIDMIND_DATA` to choose another save directory. The local FastAPI server serves the React UI, fonts and game data on loopback. Use one active training tab per model.

## Try a learning experiment

1. In **Play**, use the original Q-Learner with **Learn from play** on. Start from an unmodified model. As O, play top left, top middle, center and bottom middle.
2. The agent's final X move at bottom right receives −40. With a learning rate of 0.6, the score for that move drops from +4.00 to −22.40.
3. Select **Rematch** and repeat the first three moves. X now takes bottom middle, blocking the column. You can still win at bottom right. [See why the AI learned the block but missed the fork](MODELING.md#learn-from-a-loss). Pick **Original Q-Learner** in Lab when creating a new model to repeat the experiment.
4. In **Arena**, select Random bot for both seats to establish a baseline. Try Openings in X's seat, choose Turbo and train for 10,000 games. For a fair evaluation, run another match with Openings (fixed). Exploration is off during evaluation.
5. In **Analytics**, filter by mode and matchup. Hover over the chart for values or select one of the most recent 50 matching games to replay each turn. Win rate, rewards and state counts on the chart refer to X. The opening heatmap reports O's wins.
6. In **Lab**, copy a model before changing it, adjust rewards or exploration, and switch back to a checkpoint at any time. Select a model here to change the starting opponent in Play and Arena.

## Learning and storage

**Why do two frozen bots keep playing the same game?** A frozen model keeps its scores, and Gridmind's greedy policy always breaks ties the same way. From the same starting board, two deterministic bots repeat every move. To test a wider range of positions, put Random bot in one seat. [Explore the difference between weights and policy](MODELING.md#why-frozen-bots-repeat-games).

- O moves first. A decision spans the learner's move and the opponent's reply. The terminal update for each learner includes the final result, including a loss on the opponent's last move. Abandoned games contribute no updates.
- The default update is `Q ← Q + α (reward + γ max Q(next, legal) − Q)`. Future value is zero at the end. The default rewards are +10 for a win, +5 for a draw, −40 for a loss and 0 during play. Scores are estimates of future reward.
- Play selects the highest-valued legal action. Arena learners explore with a probability that decreases linearly over a run. Two learners use O's settings and may share weights. Duplicate a model to compare a learning copy against a frozen copy.
- Watch advances one move at a time. Fast and Turbo send batches of up to 5 and 250 games respectively. The board shows the last sampled game. Learners update after every completed game, and SQLite saves each batch together. **View results** leaves the run and opens Analytics. Large history charts group games into up to 100 blocks. Win rate rolls over approximately 100 games, or one block for larger runs.
- SQLite saves models, settings, completed games and lessons in `.gridmind/game.db`. Lab exports weights as JSON. Copy a model in Lab to retain its settings as well. The playground reads the original `table.json` and normalizes reversed legacy labels in memory. The original file stays intact.

## Pretraining dataset

Run `python3 pretrain.py` to regenerate `.gridmind/positions.json` or download the dataset from Lab. The generator enumerates legal histories, stops at wins, merges identical positions, and uses minimax to label each action. It covers 4,520 distinct nonterminal boards and 16,167 legal moves. Symmetries retain their original orientation.

Board keys have nine row-major digits from top left to bottom right. In the dataset, 0 is empty, 1 is O, and 2 is X. Each record includes the player to move, the number of histories reaching it, the probability of reaching it under uniform random play, outcomes for all nine squares (−1 loss, 0 draw, 1 win, null occupied), and all optimal move indices. These are calculated frequencies under random play, independent of human preferences.

During initialization, the learner is encoded as 2 for either seat. The three outcome labels map directly to default reward values. **Openings** seeds the first four turns (334 positions). **Expert** seeds every decision. Select **Expert (fixed)** to preserve its perfect policy. Continued Q-learning can change it. Blank models start with zero scores and break ties in row-major order.

## CLI and tests

The original terminal commands still use the Python standard library. Training writes to the specified file. The classic Tkinter interface remains available with `python3 main.py -tk`.

```sh
python3 main.py -p table.json
python3 main.py -test table.json 1000
python3 main.py -train my_ai.json 20000 0.6 0.8
```

For development, install test dependencies and run the suites. The browser suite starts a temporary server on port 18861 and uses an isolated database.

```sh
python3 -m pip install -r requirements-dev.txt
python3 -m pytest -q
npm ci
npm run build
npx playwright install chromium
npm run test:ui
```

The engine tests check both seats against every opponent continuation for the fully pretrained greedy policy. The UI tests exercise the learned rematch, arena controls, analytics, replay, model creation, saving and mobile layouts.
