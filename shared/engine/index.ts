export type {
    Card,
    CardColor,
    CardType,
    Player,
    GameState,
    TurnState,
    StackingMode,
    Ruleset,
    Rng,
    EngineState,
    EngineEvent,
} from './types'

export {
    generateFullDeck,
    shuffleDeck,
    verifyDeck,
    getDeckBreakdown,
} from './deck'

export {
    DEFAULT_STACKING_MODE,
    ALLOW_ANYTIME_WILD_DRAW4,
    canPlayCard,
    getDrawValue,
    unoPenaltyCount,
    getNextPlayerIndex,
    calculateNextPlayerIndex,
    calculateScore,
    reshuffleDeck,
    checkMercyRule,
    getWildCardColor,
    countByColor,
    rotateHands,
} from './rules'

export {
    currentPlayer,
    topCard,
    drawCardFromDeck,
    drawCardToHand,
    drawOneClassicCard,
    checkMercyElimination,
    eliminatePlayer,
    endGame,
    applyScoresToWinner,
    advanceTurn,
    playCard,
    applyCardEffect,
    resolveDiscardAllTop,
    selectDiscardAllTop,
    rotateActiveHands,
    swapHands,
    skipSwap,
    setRouletteColor,
    rouletteDrawStep,
    finishRouletteTurn,
    penalizeUnoDraws,
    drawFirstDiscard,
} from './engine'

export type { PlayCardOpts, PlayResult, RouletteOutcome } from './engine'
