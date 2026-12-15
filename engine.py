"""Play and train from either seat. Only completed rounds change a model."""
import random
from functools import lru_cache
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from qLearning import SWAP
from ticTac import ticTac


class Settings(BaseModel):
    alpha: float = Field(.6, ge=0, le=1)
    gamma: float = Field(.8, ge=0, le=1)
    exploration: float = Field(.9, ge=0, le=1)
    minimum: float = Field(.05, ge=0, le=1)
    win: float = Field(10, ge=0, le=100)
    draw: float = Field(5, ge=-100, le=100)
    loss: float = Field(-40, ge=-100, le=0)

    @model_validator(mode="after")
    def check_range(self):
        if self.minimum > self.exploration:
            raise ValueError("Minimum exploration exceeds initial exploration")
        return self


class Seat(BaseModel):
    kind: Literal["human", "learn", "frozen", "random", "minimax"]
    model: int = 1


@lru_cache(maxsize=6000)
def minimax(state, player):
    game = ticTac()
    game.board = [list(map(int, state[i:i+3])) for i in (0, 3, 6)]
    if game.checkWin(False):
        return (-1 if game.playerThatWon else 0), None
    return max((-minimax(state[:i] + str(player) + state[i+1:], 3-player)[0], i)
               for i in game.emptySpaces())


def perspective(game, player):
    key = game.board2Key()
    return key if player == 2 else key.translate(SWAP)


def values(q, key):
    row = q.qTable.get(key, [0.] * 9)
    return [round(row[i], 4) if cell == '0' else None for i, cell in enumerate(key)]


def episode(seats, models, config, moves=(), step=False, epsilon=0):
    """Replay a prefix, then make a single bot move or finish the round.

    Consecutive decisions by the same seat are a transition spanning the
    opponent's response. The last decision by *each* seat is terminal.
    """
    game = ticTac()
    history = []
    decisions = {1: [], 2: []}
    inspected = None
    while not game.checkWin(False):
        turn = len(history)
        player = turn % 2 + 1
        seat = seats[player-1]
        key = perspective(game, player)
        legal = game.emptySpaces()
        agent = models.get(seat.model) if seat.kind in ("learn", "frozen") else None
        if turn < len(moves):
            action = moves[turn]
            if action not in legal:
                raise ValueError("Square already occupied")
        elif seat.kind == "human" or (step and turn > len(moves)):
            break
        elif seat.kind == "random" or (seat.kind == "learn" and random.random() < epsilon):
            action = random.choice(legal)
        elif seat.kind == "minimax":
            _, action = minimax(game.board2Key(), player)
        else:
            row = agent.qTable.get(key, [0.] * 9)
            action = max(legal, key=row.__getitem__)
        if agent:
            inspected = (agent, key, action, player)
            if seat.kind == "learn":
                decisions[player].append((key, action, legal))
        game.playerTurn_linBoard(player, action)
        history.append(action)

    if len(history) < len(moves):
        raise ValueError("Round already finished")
    outcome = game.playerThatWon if game.checkWin(False) else None
    result = dict(moves=history, winner=outcome, view=None, lessons=[])
    if inspected:
        agent, key, action, player = inspected
        result["view"] = dict(values=values(agent, key), action=action, player=player)
    if outcome is None:
        return result

    for player, path in decisions.items():
        if not path:
            continue
        agent = models[seats[player-1].model]
        reward = config.draw if not outcome else config.win if outcome == player else config.loss
        for idx, (key, action, legal) in enumerate(path):
            terminal = idx + 1 == len(path)
            next_key, _, options = ("", None, []) if terminal else path[idx+1]
            before = agent.getQ(key, action)
            after = agent.update_transition(key, action, reward if terminal else 0,
                                            next_key, options)
            if terminal:
                preferred = max(legal, key=agent.qTable[key].__getitem__)
                result["lessons"].append(dict(player=player, action=action, before=before,
                                              after=after, reward=reward, preferred=preferred))
    return result
