# Gridmind quick start

Install Python 3.10+ and Node.js 22+ with npm. From the repository directory run

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 main.py -gui
```

The first launch builds the interface and opens [the game](http://127.0.0.1:8765). On subsequent launches, activate the environment and run `python3 main.py -gui`.

- **Play** as O against Q-Learner. With learning on, beat it and repeat the same moves to see how it adapts.
- **Arena** runs bots against each other. Choose two random bots or train Openings against one. Turbo runs up to 250 games per batch.
- **Analytics** shows results and move-by-move replays.
- **Lab** creates, copies and exports models. Start with the first four turns solved or use Expert (fixed) as a benchmark.

See the [full guide](README.md) for a reproducible rematch, training details, dataset format, CLI and tests.

Curious why a frozen bot repeats the same move? [How the bots think](MODELING.md) walks through an actual loss, the Q-table update, and how Minimax supplies the Expert model's starting scores.
