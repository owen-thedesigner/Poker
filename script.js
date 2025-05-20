const suits = ['♠', '♥', '♦', '♣'];
const values = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

let deck = [];
let communityCards = [];
let pot = 0;
let players = [];
let currentPlayerIndex = 0;
let dealerIndex = 0;
let smallBlind = 10;
let bigBlind = 20;
let currentBet = 0;
let stage = 'not-started'; // 'pre-flop', 'flop', 'turn', 'river', 'showdown'

const potEl = document.getElementById('pot');
const blindsInfoEl = document.getElementById('blinds-info');
const stageNameEl = document.getElementById('stage-name');
const playersContainer = document.getElementById('players-container');
const communityCardsEl = document.getElementById('community-cards');
const messageEl = document.getElementById('message');
const startBtn = document.getElementById('start-btn');
const raiseInput = document.getElementById('raise-input');

const checkBtn = document.getElementById('check-btn');
const callBtn = document.getElementById('call-btn');
const raiseBtn = document.getElementById('raise-btn');
const foldBtn = document.getElementById('fold-btn');

startBtn.addEventListener('click', startGame);
checkBtn.addEventListener('click', () => playerAction('check'));
callBtn.addEventListener('click', () => playerAction('call'));
raiseBtn.addEventListener('click', () => playerAction('raise'));
foldBtn.addEventListener('click', () => playerAction('fold'));

disableActions();

function disableActions() {
  checkBtn.disabled = true;
  callBtn.disabled = true;
  raiseBtn.disabled = true;
  foldBtn.disabled = true;
  raiseInput.disabled = true;
}

function enableActions() {
  checkBtn.disabled = false;
  callBtn.disabled = false;
  raiseBtn.disabled = false;
  foldBtn.disabled = false;
  raiseInput.disabled = false;
}

function createDeck() {
  deck = [];
  for (let suit of suits) {
    for (let value of values) {
      deck.push({ value, suit });
    }
  }
}

function shuffleDeck() {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

function dealCard() {
  return deck.pop();
}

function startGame() {
  players = [];
  pot = 0;
  currentBet = 0;
  communityCards = [];
  stage = 'pre-flop';

  createDeck();
  shuffleDeck();

  // Create 6 players, 0 is human
  for (let i = 0; i < 6; i++) {
    players.push({
      name: i === 0 ? 'You' : `AI ${i}`,
      hand: [dealCard(), dealCard()],
      chips: 1000,
      folded: false,
      currentBet: 0,
      acted: false,
    });
  }

  dealerIndex = (dealerIndex + 1) % 6;
  assignBlinds();

  renderPlayers();
  renderCommunity();
  updateUI();
  setStageName();
  setMessage("Game started.");

  // First to act is player after big blind (dealerIndex + 3)
  currentPlayerIndex = (dealerIndex + 3) % 6;
  if (players[currentPlayerIndex].folded) {
    currentPlayerIndex = getNextActivePlayer(currentPlayerIndex);
  }

  startBtn.disabled = true;

  if (currentPlayerIndex === 0) {
    setMessage("Your turn.");
    enableActions();
  } else {
    disableActions();
    setMessage(`${players[currentPlayerIndex].name}'s turn.`);
    setTimeout(nextTurn, 1000);
  }
}

function assignBlinds() {
  // Reset players
  players.forEach(p => {
    p.currentBet = 0;
    p.folded = false;
    p.acted = false;
  });

  let sb = (dealerIndex + 1) % 6;
  let bb = (dealerIndex + 2) % 6;

  // Deduct blinds from chips and update pot
  players[sb].chips -= smallBlind;
  players[sb].currentBet = smallBlind;
  players[bb].chips -= bigBlind;
  players[bb].currentBet = bigBlind;

  currentBet = bigBlind;
  pot = smallBlind + bigBlind;

  blindsInfoEl.innerText =
    `Dealer: ${players[dealerIndex].name}, SB: ${players[sb].name}, BB: ${players[bb].name}`;
}

function renderPlayers() {
  playersContainer.innerHTML = '';
  players.forEach((player, i) => {
    const div = document.createElement('div');
    div.className = 'player-box';
    div.innerHTML = `
      <strong>${player.name}</strong><br>
      Chips: $${player.chips}<br>
      ${player.folded ? '<em>Folded</em><br>' : ''}
      Bet: $${player.currentBet}<br>
      <div class="hand" id="hand-${i}"></div>
    `;
    playersContainer.appendChild(div);

    if (i === 0) {
      renderHand(player.hand, `hand-${i}`);
    } else {
      if (!player.folded) {
        // Hide AI cards
        renderHand([{ value: '?', suit: '?' }, { value: '?', suit: '?' }], `hand-${i}`);
      } else {
        document.getElementById(`hand-${i}`).innerHTML = '';
      }
    }
  });
}

function renderHand(hand, containerId) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  hand.forEach(card => {
    const div = document.createElement('div');
    div.className = 'card';
    div.innerText = `${card.value}${card.suit}`;
    container.appendChild(div);
  });
}

function renderCommunity() {
  renderHand(communityCards, 'community-cards');
}

function updateUI() {
  potEl.innerText = pot;
  renderPlayers();
  renderCommunity();
}

function setMessage(msg) {
  messageEl.innerText = msg;
}

function setStageName() {
  const stageNames = {
    'pre-flop': 'Pre-Flop',
    'flop': 'Flop',
    'turn': 'Turn',
    'river': 'River',
    'showdown': 'Showdown',
    'not-started': 'Not Started'
  };
  stageNameEl.innerText = stageNames[stage];
}

function playerAction(action) {
  if (stage === 'showdown') {
    setMessage("Game is over. Start a new game.");
    return;
  }
  if (currentPlayerIndex !== 0) {
    setMessage("It's not your turn.");
    return;
  }
  let player = players[0];
  if (player.folded) {
    setMessage("You have folded.");
    return;
  }

  if (action === 'fold') {
    player.folded = true;
    player.acted = true;
    setMessage("You folded.");
  } else if (action === 'call') {
    const toCall = currentBet - player.currentBet;
    if (toCall > player.chips) {
      setMessage("You don't have enough chips to call.");
      return;
    }
    player.chips -= toCall;
    pot += toCall;
    player.currentBet += toCall;
    player.acted = true;
    setMessage("You called.");
  } else if (action === 'check') {
    if (player.currentBet < currentBet) {
      setMessage("Can't check. You must call or fold.");
      return;
    }
    player.acted = true;
    setMessage("You checked.");
  } else if (action === 'raise') {
    let raiseAmt = parseInt(raiseInput.value);
    if (isNaN(raiseAmt) || raiseAmt <= 0) {
      setMessage("Invalid raise amount.");
      return;
    }
    const totalBet = currentBet + raiseAmt;
    if (totalBet - player.currentBet > player.chips) {
      setMessage("You don't have enough chips to raise that amount.");
      return;
    }
    player.chips -= (totalBet - player.currentBet);
    pot += (totalBet - player.currentBet);
    player.currentBet = totalBet;
    currentBet = totalBet;
    player.acted = true;

    // Reset acted for others so they can react to raise
    players.forEach((p, idx) => {
      if (idx !== 0 && !p.folded) {
        p.acted = false;
      }
    });

    setMessage(`You raised by $${raiseAmt}.`);
  }

  updateUI();
  disableActions();

  if (checkEndOfRound()) {
    advanceStage();
  } else {
    currentPlayerIndex = getNextActivePlayer(currentPlayerIndex);
    if (currentPlayerIndex === 0) {
      enableActions();
      setMessage("Your turn.");
    } else {
      setMessage(`${players[currentPlayerIndex].name}'s turn.`);
      setTimeout(nextTurn, 1000);
    }
  }
}

function nextTurn() {
  let player = players[currentPlayerIndex];
  if (player.folded) {
    currentPlayerIndex = getNextActivePlayer(currentPlayerIndex);
    nextTurn();
    return;
  }

  // AI logic
  if (currentPlayerIndex !== 0) {
    aiAction(player);
  }
}

function aiAction(player) {
  // Simple AI: call if can, else fold. Occasionally raise.
  let toCall = currentBet - player.currentBet;

  if (toCall === 0) {
    // Can check or raise
    let actionRoll = Math.random();
    if (actionRoll < 0.7) {
      // Check
      player.acted = true;
      setMessage(`${player.name} checked.`);
    } else {
      // Raise
      let raiseAmt = Math.min(50, player.chips);
      if (raiseAmt > 0) {
        player.chips -= raiseAmt;
        pot += raiseAmt;
        currentBet += raiseAmt;
        player.currentBet = currentBet;
        player.acted = true;

        // Reset acted for others so they can react to raise
        players.forEach((p, idx) => {
          if (idx !== currentPlayerIndex && !p.folded) {
            p.acted = false;
          }
        });
        setMessage(`${player.name} raised by $${raiseAmt}.`);
      } else {
        player.acted = true;
        setMessage(`${player.name} checked.`);
      }
    }
  } else {
    // Need to call or fold
    if (toCall > player.chips) {
      // Can't call, fold
      player.folded = true;
      player.acted = true;
      setMessage(`${player.name} folded.`);
    } else {
      // 70% chance call, 30% fold
      if (Math.random() < 0.7) {
        player.chips -= toCall;
        pot += toCall;
        player.currentBet += toCall;
        player.acted = true;
        setMessage(`${player.name} called.`);
      } else {
        player.folded = true;
        player.acted = true;
        setMessage(`${player.name} folded.`);
      }
    }
  }

  updateUI();

  if (checkEndOfRound()) {
    advanceStage();
  } else {
    currentPlayerIndex = getNextActivePlayer(currentPlayerIndex);
    if (currentPlayerIndex === 0) {
      enableActions();
      setMessage("Your turn.");
    } else {
      setTimeout(nextTurn, 1000);
    }
  }
}

function getNextActivePlayer(current) {
  let next = (current + 1) % players.length;
  while (players[next].folded) {
    next = (next + 1) % players.length;
    if (next === current) break;
  }
  return next;
}

function checkEndOfRound() {
  // Round ends if all active players have acted and have matched currentBet (or folded)
  let activePlayers = players.filter(p => !p.folded);
  if (activePlayers.length === 1) {
    // Only one player left, end round
    return true;
  }

  for (let p of activePlayers) {
    if (!p.acted) return false;
    if (p.currentBet !== currentBet) return false;
  }
  return true;
}

function advanceStage() {
  // Reset player bets for next round
  players.forEach(p => {
    p.currentBet = 0;
    p.acted = false;
  });
  currentBet = 0;

  if (stage === 'pre-flop') {
    // Reveal flop (3 cards)
    communityCards.push(dealCard());
    communityCards.push(dealCard());
    communityCards.push(dealCard());
    stage = 'flop';
  } else if (stage === 'flop') {
    communityCards.push(dealCard()); // turn
    stage = 'turn';
  } else if (stage === 'turn') {
    communityCards.push(dealCard()); // river
    stage = 'river';
  } else if (stage === 'river') {
    stage = 'showdown';
    determineWinner();
    return;
  }

  setStageName();
  renderCommunity();
  updateUI();

  // Next to act is player after dealer
  currentPlayerIndex = getNextActivePlayer(dealerIndex);
  if (players[currentPlayerIndex].folded) {
    currentPlayerIndex = getNextActivePlayer(currentPlayerIndex);
  }

  if (currentPlayerIndex === 0) {
    enableActions();
    setMessage("Your turn.");
  } else {
    disableActions();
    setMessage(`${players[currentPlayerIndex].name}'s turn.`);
    setTimeout(nextTurn, 1000);
  }
}

function determineWinner() {
  // For simplicity, winner is player with highest card in hand + community (not real poker rules)
  // You can improve with proper hand evaluation

  let activePlayers = players.filter(p => !p.folded);

  if (activePlayers.length === 1) {
    setMessage(`${activePlayers[0].name} wins the pot of $${pot}!`);
    activePlayers[0].chips += pot;
    updateUI();
    startBtn.disabled = false;
    disableActions();
    return;
  }

  let bestPlayer = null;
  let bestRank = -1;

  function cardValue(card) {
    if (card.value === 'A') return 14;
    if (card.value === 'K') return 13;
    if (card.value === 'Q') return 12;
    if (card.value === 'J') return 11;
    return
  }}function determineWinner() {
    // Filter active players who didn't fold
    let activePlayers = players.filter(p => !p.folded);
  
    if (activePlayers.length === 1) {
      setMessage(`${activePlayers[0].name} wins the pot of $${pot}!`);
      activePlayers[0].chips += pot;
      pot = 0;
      updateUI();
      startBtn.disabled = false;
      disableActions();
      return;
    }
  
    let bestPlayer = null;
    let bestRank = -1;
  
    function cardValue(card) {
      if (card.value === 'A') return 14;
      if (card.value === 'K') return 13;
      if (card.value === 'Q') return 12;
      if (card.value === 'J') return 11;
      return parseInt(card.value);
    }
  
    for (let player of activePlayers) {
      let allCards = [...player.hand, ...communityCards];
      let maxCardValue = Math.max(...allCards.map(cardValue));
      if (maxCardValue > bestRank) {
        bestRank = maxCardValue;
        bestPlayer = player;
      }
    }
  
    setMessage(`${bestPlayer.name} wins the pot of $${pot} with highest card!`);
    bestPlayer.chips += pot;
    pot = 0;
    updateUI();
    startBtn.disabled = false;
    disableActions();
  }
  function startGame() {
    pot = 0;
    currentBet = 0;
    stage = 'pre-flop';
    communityCards = [];
  
    createDeck();
    shuffleDeck();
  
    if (players.length === 0) {
      // First time setup: create players with 1000 chips each
      for (let i = 0; i < 6; i++) {
        players.push({
          name: i === 0 ? 'You' : `AI ${i}`,
          chips: 1000,
          folded: false,
          currentBet: 0,
          hand: []
        });
      }
    } else {
      // For subsequent rounds, reset status but keep chips
      players.forEach(player => {
        player.folded = false;
        player.currentBet = 0;
        player.hand = [];
      });
    }
  
    // Deal new cards
    for (let player of players) {
      player.hand = [dealCard(), dealCard()];
    }
  
    dealerIndex = (dealerIndex + 1) % 6;
    assignBlinds();
    renderPlayers();
    renderCommunity();
    updateUI();
    enableActions();
    setMessage("Game started! Your turn will come soon.");
  
    currentPlayerIndex = (dealerIndex + 3) % 6; // First to act after big blind
    nextTurn();
  }
    