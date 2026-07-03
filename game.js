/* =========================================================================
   OAKWOOD CHESS — game.js
   Board rendering + interaction, move handling, and a from-scratch AI
   (minimax with alpha-beta pruning, piece-square tables, quiescence search,
   iterative deepening) built on top of chess.js for legal move generation.
   ========================================================================= */

(() => {
  "use strict";

  /* ---------------------------------------------------------------------
     CONSTANTS
  --------------------------------------------------------------------- */
  const FILES = "abcdefgh";

  const PIECE_UNICODE = {
    w: { p: "♙", n: "♘", b: "♗", r: "♖", q: "♕", k: "♔" },
    b: { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" },
  };

  const PIECE_NAMES = { p: "Pawn", n: "Knight", b: "Bishop", r: "Rook", q: "Queen", k: "King" };

  const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

  // Piece-square tables (white's perspective, row0 = rank8 ... row7 = rank1)
  const PAWN_PST = [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ];
  const KNIGHT_PST = [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50,
  ];
  const BISHOP_PST = [
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5, 10, 10,  5,  0,-10,
    -10,  5,  5, 10, 10,  5,  5,-10,
    -10,  0, 10, 10, 10, 10,  0,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  5,  0,  0,  0,  0,  5,-10,
    -20,-10,-10,-10,-10,-10,-10,-20,
  ];
  const ROOK_PST = [
      0,  0,  0,  0,  0,  0,  0,  0,
      5, 10, 10, 10, 10, 10, 10,  5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
      0,  0,  0,  5,  5,  0,  0,  0,
  ];
  const QUEEN_PST = [
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5,  5,  5,  5,  0,-10,
     -5,  0,  5,  5,  5,  5,  0, -5,
      0,  0,  5,  5,  5,  5,  0, -5,
    -10,  5,  5,  5,  5,  5,  0,-10,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20,
  ];
  const KING_MG_PST = [
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -10,-20,-20,-20,-20,-20,-20,-10,
     20, 20,  0,  0,  0,  0, 20, 20,
     20, 30, 10,  0,  0, 10, 30, 20,
  ];
  const KING_EG_PST = [
    -50,-40,-30,-20,-20,-30,-40,-50,
    -30,-20,-10,  0,  0,-10,-20,-30,
    -30,-10, 20, 30, 30, 20,-10,-30,
    -30,-10, 30, 40, 40, 30,-10,-30,
    -30,-10, 30, 40, 40, 30,-10,-30,
    -30,-10, 20, 30, 30, 20,-10,-30,
    -30,-30,  0,  0,  0,  0,-30,-30,
    -50,-30,-30,-30,-30,-30,-30,-50,
  ];
  const PST = { p: PAWN_PST, n: KNIGHT_PST, b: BISHOP_PST, r: ROOK_PST, q: QUEEN_PST };
  const ENDGAME_MATERIAL_THRESHOLD = 2400;
  const MATE_SCORE = 100000;

  const DIFFICULTY = {
    easy:   { label: "Easy",   depth: 1, timeLimitMs: 500,  randomChance: 0.40, randomMargin: 90, quiescence: false },
    medium: { label: "Medium", depth: 2, timeLimitMs: 800,  randomChance: 0.15, randomMargin: 45, quiescence: false },
    hard:   { label: "Hard",   depth: 3, timeLimitMs: 1400, randomChance: 0.0,  randomMargin: 15, quiescence: false },
    master: { label: "Master", depth: 3, timeLimitMs: 2200, randomChance: 0.0,  randomMargin: 0,  quiescence: true  },
    expert: { label: "Expert", depth: 4, timeLimitMs: 3800, randomChance: 0.0,  randomMargin: 0,  quiescence: true  },
  };

  /* ---------------------------------------------------------------------
     STATE
  --------------------------------------------------------------------- */
  const game = new Chess();

  let mode = "pvp";              // 'pvp' | 'pvc'
  let difficulty = "medium";
  let humanColor = "w";          // used only in pvc
  let flipped = false;
  let selectedSquare = null;
  let legalTargets = [];
  let lastMove = null;           // { from, to }
  let capturedByWhite = [];      // pieces white has captured (black pieces)
  let capturedByBlack = [];
  let thinking = false;
  let soundOn = true;
  let pendingPromotion = null;   // { from, to }
  let pendingDiffChoice = "medium";
  let pendingSideChoice = "w";

  /* ---------------------------------------------------------------------
     DOM REFS
  --------------------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const statusLineEl = $("statusLine");
  const moveListEl = $("moveList");
  const chipTop = $("chipTop"), chipBottom = $("chipBottom");
  const chipTopName = $("chipTopName"), chipBottomName = $("chipBottomName");
  const chipTopCaptured = $("chipTopCaptured"), chipBottomCaptured = $("chipBottomCaptured");
  const thinkingRow = $("thinkingRow");
  const engineBadge = $("engineBadge");
  const difficultyBlock = $("difficultyBlock");
  const headerMode = $("headerMode");
  const promoModal = $("promoModal");
  const promoOptions = $("promoOptions");
  const overModal = $("overModal");

  /* ---------------------------------------------------------------------
     AUDIO (synthesized — no external assets)
  --------------------------------------------------------------------- */
  let actx = null;
  function ensureAudio() {
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { actx = null; }
    }
    return actx;
  }
  function playTone(freq, duration, type, gainPeak) {
    if (!soundOn) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.value = freq;
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
  function sfxMove() { playTone(520, 0.09, "triangle", 0.10); }
  function sfxCapture() { playTone(300, 0.14, "sawtooth", 0.09); setTimeout(() => playTone(220, 0.12, "sawtooth", 0.07), 40); }
  function sfxCheck() { playTone(700, 0.16, "square", 0.06); setTimeout(() => playTone(880, 0.18, "square", 0.06), 90); }
  function sfxEnd() { [523, 659, 784].forEach((f, i) => setTimeout(() => playTone(f, 0.5, "sine", 0.07), i * 110)); }
  function sfxSelect() { playTone(950, 0.05, "sine", 0.04); }

  /* ---------------------------------------------------------------------
     START SCREEN LOGIC
  --------------------------------------------------------------------- */
  const stepMode = $("stepMode"), stepComputer = $("stepComputer"), stepPvp = $("stepPvp");

  document.querySelectorAll(".mode-card").forEach((card) => {
    card.addEventListener("click", () => {
      const chosen = card.dataset.mode;
      stepMode.classList.add("hidden");
      if (chosen === "pvc") {
        stepComputer.classList.remove("hidden");
      } else {
        stepPvp.classList.remove("hidden");
      }
    });
  });
  $("backToMode").addEventListener("click", () => {
    stepComputer.classList.add("hidden");
    stepMode.classList.remove("hidden");
  });
  $("backToModeFromPvp").addEventListener("click", () => {
    stepPvp.classList.add("hidden");
    stepMode.classList.remove("hidden");
  });

  document.querySelectorAll(".diff-card").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll(".diff-card").forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      pendingDiffChoice = card.dataset.diff;
    });
  });
  document.querySelector('.diff-card[data-diff="medium"]').classList.add("active");

  document.querySelectorAll(".side-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".side-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      pendingSideChoice = btn.dataset.side;
    });
  });

  $("beginComputer").addEventListener("click", () => {
    mode = "pvc";
    difficulty = pendingDiffChoice;
    humanColor = pendingSideChoice === "random" ? (Math.random() < 0.5 ? "w" : "b") : pendingSideChoice;
    startGame();
  });
  $("beginPvp").addEventListener("click", () => {
    mode = "pvp";
    startGame();
  });

  function startGame() {
    game.reset();
    selectedSquare = null;
    legalTargets = [];
    lastMove = null;
    capturedByWhite = [];
    capturedByBlack = [];
    thinking = false;
    flipped = mode === "pvc" && humanColor === "b";

    $("startScreen").classList.add("hidden");
    $("app").classList.remove("hidden");
    overModal.classList.add("hidden");

    headerMode.textContent = mode === "pvp" ? "Two Players" : `Vs Computer · ${DIFFICULTY[difficulty].label}`;
    if (mode === "pvc") {
      difficultyBlock.classList.remove("hidden");
      engineBadge.innerHTML = `<span>${DIFFICULTY[difficulty].label}</span><span>You: ${humanColor === "w" ? "White ♔" : "Black ♚"}</span>`;
    } else {
      difficultyBlock.classList.add("hidden");
    }

    render();
    maybeTriggerAI();
  }

  /* ---------------------------------------------------------------------
     RENDERING
  --------------------------------------------------------------------- */
  function squareName(row, col) {
    // row 0..7 top->bottom (rank8..rank1) in unflipped orientation
    const file = FILES[col];
    const rank = 8 - row;
    return `${file}${rank}`;
  }

  function render() {
    boardEl.innerHTML = "";
    const board = game.board();
    const inCheck = game.in_check();
    const turn = game.turn();

    for (let displayRow = 0; displayRow < 8; displayRow++) {
      for (let displayCol = 0; displayCol < 8; displayCol++) {
        const row = flipped ? 7 - displayRow : displayRow;
        const col = flipped ? 7 - displayCol : displayCol;
        const sqName = squareName(row, col);
        const sq = document.createElement("div");
        sq.className = "square " + (((row + col) % 2 === 0) ? "light" : "dark");
        sq.dataset.square = sqName;

        if (lastMove && (sqName === lastMove.from)) sq.classList.add("last-from");
        if (lastMove && (sqName === lastMove.to)) sq.classList.add("last-to");
        if (selectedSquare === sqName) sq.classList.add("selected");

        const piece = board[row][col];
        if (piece) {
          const isKingInCheck = inCheck && piece.type === "k" && piece.color === turn;
          if (isKingInCheck) sq.classList.add("check-square");
          const span = document.createElement("span");
          span.className = `piece piece-${piece.color} draggable-piece` + (isKingInCheck ? " king-in-check" : "");
          span.textContent = PIECE_UNICODE[piece.color][piece.type];
          span.dataset.square = sqName;
          sq.appendChild(span);
        }

        if (legalTargets.includes(sqName)) {
          sq.classList.add(piece ? "legal-capture" : "legal-dot");
        }

        // edge coordinate labels
        if (displayCol === 0) {
          const l = document.createElement("span");
          l.className = "sq-label rank";
          l.textContent = 8 - row;
          sq.appendChild(l);
        }
        if (displayRow === 7) {
          const l = document.createElement("span");
          l.className = "sq-label file";
          l.textContent = FILES[col];
          sq.appendChild(l);
        }

        sq.addEventListener("click", () => onSquareClick(sqName));
        boardEl.appendChild(sq);
      }
    }

    updateChips();
    updateStatusLine();
    updateMoveList();
    updateEngineBadge();
  }

  function updateChips() {
    const whiteBottom = !flipped;
    const topColor = whiteBottom ? "b" : "w";
    const bottomColor = whiteBottom ? "w" : "b";

    chipTopName.textContent = labelForColor(topColor);
    chipBottomName.textContent = labelForColor(bottomColor);
    chipTop.classList.toggle("active", game.turn() === topColor);
    chipBottom.classList.toggle("active", game.turn() === bottomColor);

    renderCapturedRow(chipTopCaptured, topColor === "w" ? capturedByWhite : capturedByBlack, topColor);
    renderCapturedRow(chipBottomCaptured, bottomColor === "w" ? capturedByWhite : capturedByBlack, bottomColor);
  }

  function labelForColor(color) {
    if (mode === "pvp") return color === "w" ? "White" : "Black";
    const isHuman = color === humanColor;
    if (color === "w") return isHuman ? "White (You)" : "White (Oakwood)";
    return isHuman ? "Black (You)" : "Black (Oakwood)";
  }

  function renderCapturedRow(el, capturedList, ownerColor) {
    // capturedList holds the piece TYPES captured, always shown as the opponent's glyphs (dim)
    const opponentColor = ownerColor === "w" ? "b" : "w";
    let html = capturedList.map((t) => PIECE_UNICODE[opponentColor][t]).join(" ");
    const advantage = materialAdvantage(ownerColor);
    if (advantage > 0) html += `<span class="cap-adv">+${advantage}</span>`;
    el.innerHTML = html;
  }

  function materialAdvantage(color) {
    const mine = (color === "w" ? capturedByWhite : capturedByBlack).reduce((s, t) => s + PIECE_VALUES[t], 0);
    const theirs = (color === "w" ? capturedByBlack : capturedByWhite).reduce((s, t) => s + PIECE_VALUES[t], 0);
    return Math.round((mine - theirs) / 100);
  }

  function updateStatusLine() {
    statusLineEl.classList.remove("check");
    if (game.in_checkmate()) {
      const winner = game.turn() === "w" ? "Black" : "White";
      statusLineEl.textContent = `Checkmate — ${winner} wins`;
      statusLineEl.classList.add("check");
      return;
    }
    if (game.in_stalemate()) { statusLineEl.textContent = "Stalemate — draw"; return; }
    if (game.insufficient_material()) { statusLineEl.textContent = "Draw — insufficient material"; return; }
    if (game.in_threefold_repetition()) { statusLineEl.textContent = "Draw — threefold repetition"; return; }
    if (game.in_draw()) { statusLineEl.textContent = "Draw — 50-move rule"; return; }

    const who = game.turn() === "w" ? labelForColor("w") : labelForColor("b");
    if (game.in_check()) {
      statusLineEl.textContent = `${who} is in check`;
      statusLineEl.classList.add("check");
    } else if (thinking) {
      statusLineEl.textContent = `${who} to move`;
    } else {
      statusLineEl.textContent = `${who} to move`;
    }
  }

  function updateMoveList() {
    const history = game.history();
    if (history.length === 0) {
      moveListEl.innerHTML = `<div class="move-list-empty">No moves yet. Make the first one.</div>`;
      return;
    }
    let html = "";
    for (let i = 0; i < history.length; i += 2) {
      const num = i / 2 + 1;
      const white = history[i] || "";
      const black = history[i + 1] || "";
      const isLastWhite = i === history.length - 1;
      const isLastBlack = i + 1 === history.length - 1;
      html += `<div class="move-num">${num}.</div>`;
      html += `<div class="move-san${isLastWhite ? " current" : ""}">${white}</div>`;
      html += `<div class="move-san${isLastBlack ? " current" : ""}">${black}</div>`;
    }
    moveListEl.innerHTML = html;
    moveListEl.scrollTop = moveListEl.scrollHeight;
  }

  function updateEngineBadge() {
    if (mode !== "pvc") return;
    engineBadge.innerHTML = `<span>${DIFFICULTY[difficulty].label}</span><span>You: ${humanColor === "w" ? "White ♔" : "Black ♚"}</span>`;
  }

  /* ---------------------------------------------------------------------
     INTERACTION
  --------------------------------------------------------------------- */
  function isHumanTurn() {
    if (thinking) return false;
    if (game.game_over()) return false;
    if (mode === "pvp") return true;
    return game.turn() === humanColor;
  }

  function onSquareClick(sqName) {
    if (!isHumanTurn()) return;

    if (selectedSquare && legalTargets.includes(sqName)) {
      attemptMove(selectedSquare, sqName);
      return;
    }

    const piece = game.get(sqName);
    if (piece && piece.color === game.turn()) {
      selectedSquare = sqName;
      legalTargets = game.moves({ square: sqName, verbose: true }).map((m) => m.to);
      sfxSelect();
      render();
      return;
    }

    // clicked empty / opponent square without valid target: clear selection
    selectedSquare = null;
    legalTargets = [];
    render();
  }

  function attemptMove(from, to) {
    const moves = game.moves({ square: from, verbose: true });
    const match = moves.find((m) => m.to === to);
    if (!match) return;

    if (match.flags.includes("p")) {
      pendingPromotion = { from, to };
      openPromotionModal(match.color);
      return;
    }

    executeMove({ from, to });
  }

  function executeMove(moveArg) {
    const beforeTurn = game.turn();
    const result = game.move(moveArg);
    if (!result) return;

    if (result.captured) {
      if (result.color === "w") capturedByWhite.push(result.captured);
      else capturedByBlack.push(result.captured);
    }

    lastMove = { from: result.from, to: result.to };
    selectedSquare = null;
    legalTargets = [];

    render();
    animateLastMove();

    if (game.in_checkmate() || game.in_draw() || game.in_stalemate() || game.in_threefold_repetition() || game.insufficient_material()) {
      if (result.captured) sfxCapture(); else sfxMove();
      setTimeout(showGameOver, 420);
      return;
    }
    if (game.in_check()) sfxCheck();
    else if (result.captured) sfxCapture();
    else sfxMove();

    maybeTriggerAI();
  }

  function animateLastMove() {
    const el = boardEl.querySelector(`.square[data-square="${lastMove.to}"] .piece`);
    if (el) { el.classList.add("pop"); setTimeout(() => el.classList.remove("pop"), 240); }
  }

  /* ---------------------------------------------------------------------
     PROMOTION MODAL
  --------------------------------------------------------------------- */
  function openPromotionModal(color) {
    promoOptions.innerHTML = "";
    ["q", "r", "b", "n"].forEach((type) => {
      const btn = document.createElement("button");
      btn.className = "promo-btn";
      btn.innerHTML = `<span class="piece piece-${color}">${PIECE_UNICODE[color][type]}</span>`;
      btn.title = PIECE_NAMES[type];
      btn.addEventListener("click", () => {
        promoModal.classList.add("hidden");
        const { from, to } = pendingPromotion;
        pendingPromotion = null;
        executeMove({ from, to, promotion: type });
      });
      promoOptions.appendChild(btn);
    });
    promoModal.classList.remove("hidden");
  }

  /* ---------------------------------------------------------------------
     GAME OVER
  --------------------------------------------------------------------- */
  function showGameOver() {
    sfxEnd();
    let title = "Draw", sub = "The game is even.", glyph = "♟";
    if (game.in_checkmate()) {
      const winner = game.turn() === "w" ? "b" : "w";
      title = "Checkmate";
      sub = `${winner === "w" ? "White" : "Black"} wins the game.`;
      glyph = winner === "w" ? "♔" : "♚";
    } else if (game.in_stalemate()) {
      title = "Stalemate"; sub = "No legal moves — the game is drawn.";
    } else if (game.insufficient_material()) {
      title = "Draw"; sub = "Insufficient material to checkmate.";
    } else if (game.in_threefold_repetition()) {
      title = "Draw"; sub = "Position repeated three times.";
    } else {
      title = "Draw"; sub = "Fifty moves without a capture or pawn move.";
    }
    $("overGlyph").textContent = glyph;
    $("overTitle").textContent = title;
    $("overSub").textContent = sub;
    overModal.classList.remove("hidden");
  }

  $("overMenuBtn").addEventListener("click", () => {
    overModal.classList.add("hidden");
    $("app").classList.add("hidden");
    $("startScreen").classList.remove("hidden");
    stepComputer.classList.add("hidden");
    stepPvp.classList.add("hidden");
    stepMode.classList.remove("hidden");
  });
  $("overRematchBtn").addEventListener("click", () => {
    overModal.classList.add("hidden");
    startGame();
  });

  /* ---------------------------------------------------------------------
     HEADER CONTROLS
  --------------------------------------------------------------------- */
  $("newGameBtn").addEventListener("click", () => { if (!thinking) startGame(); });
  $("flipBtn").addEventListener("click", () => { flipped = !flipped; render(); });
  $("soundToggle").addEventListener("click", () => {
    soundOn = !soundOn;
    $("soundIconOn").classList.toggle("hidden", !soundOn);
    $("soundIconOff").classList.toggle("hidden", soundOn);
    if (soundOn) sfxSelect();
  });
  $("undoBtn").addEventListener("click", () => {
    if (thinking) return;
    if (game.history().length === 0) return;
    game.undo();
    if (mode === "pvc" && game.history().length > 0 && game.turn() !== humanColor) {
      // keep undoing until it's the human's turn (undo the AI's reply too)
      game.undo();
    }
    // Recompute captured lists from scratch to stay perfectly in sync
    recomputeCapturedFromHistory();
    selectedSquare = null;
    legalTargets = [];
    lastMove = lastMoveFromHistory();
    render();
    maybeTriggerAI();
  });

  function recomputeCapturedFromHistory() {
    capturedByWhite = [];
    capturedByBlack = [];
    const verboseHistory = game.history({ verbose: true });
    verboseHistory.forEach((m) => {
      if (m.captured) {
        if (m.color === "w") capturedByWhite.push(m.captured);
        else capturedByBlack.push(m.captured);
      }
    });
  }

  function lastMoveFromHistory() {
    const h = game.history({ verbose: true });
    if (h.length === 0) return null;
    const last = h[h.length - 1];
    return { from: last.from, to: last.to };
  }

  /* =========================================================================
     AI ENGINE
     ========================================================================= */

  function evaluateBoard() {
    const board = game.board();
    let totalMaterial = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = board[r][c];
        if (sq && sq.type !== "k") totalMaterial += PIECE_VALUES[sq.type];
      }
    }
    const endgame = totalMaterial < ENDGAME_MATERIAL_THRESHOLD;

    let score = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = board[r][c];
        if (!sq) continue;
        const idx = r * 8 + c;
        const mirrored = (7 - r) * 8 + c;
        const useIdx = sq.color === "w" ? idx : mirrored;
        let pstVal;
        if (sq.type === "k") pstVal = (endgame ? KING_EG_PST : KING_MG_PST)[useIdx];
        else pstVal = PST[sq.type][useIdx];
        const val = PIECE_VALUES[sq.type] + pstVal;
        score += sq.color === "w" ? val : -val;
      }
    }
    return score;
  }

  function moveOrderScore(m) {
    let s = 0;
    if (m.flags && m.flags.includes("p")) s += 900;
    if (m.captured) s += 1000 + PIECE_VALUES[m.captured] * 10 - PIECE_VALUES[m.piece];
    if (m.flags && (m.flags.includes("k") || m.flags.includes("q"))) s += 50; // castling
    return s;
  }

  function orderedMoves() {
    const moves = game.moves({ verbose: true });
    moves.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
    return moves;
  }

  class SearchTimeout extends Error {}

  function quiescence(alpha, beta, deadline, qdepth) {
    if (Date.now() > deadline) throw new SearchTimeout();
    const standPat = evaluateBoard();
    const maximizing = game.turn() === "w";

    if (qdepth <= 0) return standPat;

    if (maximizing) {
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
    } else {
      if (standPat <= alpha) return alpha;
      if (standPat < beta) beta = standPat;
    }

    const captures = game.moves({ verbose: true }).filter((m) => m.captured || (m.flags && m.flags.includes("p")));
    captures.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));

    for (const m of captures) {
      game.move(m);
      let ev;
      try { ev = quiescence(alpha, beta, deadline, qdepth - 1); }
      finally { game.undo(); }

      if (maximizing) {
        if (ev > alpha) alpha = ev;
        if (alpha >= beta) return beta;
      } else {
        if (ev < beta) beta = ev;
        if (beta <= alpha) return alpha;
      }
    }
    return maximizing ? alpha : beta;
  }

  function minimax(depth, alpha, beta, deadline, useQuiescence) {
    if (Date.now() > deadline) throw new SearchTimeout();

    if (game.in_checkmate()) {
      return game.turn() === "w" ? -MATE_SCORE - depth : MATE_SCORE + depth;
    }
    if (game.in_stalemate() || game.in_draw() || game.in_threefold_repetition() || game.insufficient_material()) {
      return 0;
    }
    if (depth === 0) {
      return useQuiescence ? quiescence(alpha, beta, deadline, 4) : evaluateBoard();
    }

    const maximizing = game.turn() === "w";
    const moves = orderedMoves();

    if (maximizing) {
      let best = -Infinity;
      for (const m of moves) {
        game.move(m);
        let ev;
        try { ev = minimax(depth - 1, alpha, beta, deadline, useQuiescence); }
        finally { game.undo(); }
        if (ev > best) best = ev;
        if (ev > alpha) alpha = ev;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of moves) {
        game.move(m);
        let ev;
        try { ev = minimax(depth - 1, alpha, beta, deadline, useQuiescence); }
        finally { game.undo(); }
        if (ev < best) best = ev;
        if (ev < beta) beta = ev;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function getBestMove(diffKey) {
    const config = DIFFICULTY[diffKey];
    let moves = orderedMoves();
    if (moves.length === 0) return null;

    if (Math.random() < config.randomChance) {
      return moves[Math.floor(Math.random() * moves.length)];
    }

    const maximizing = game.turn() === "w";
    const deadline = Date.now() + config.timeLimitMs;

    let bestMove = moves[0];
    let finalScores = [{ move: moves[0], score: maximizing ? -Infinity : Infinity }];

    try {
      for (let depth = 1; depth <= config.depth; depth++) {
        let alpha = -Infinity, beta = Infinity;
        const depthScores = [];
        let depthBest = null;
        let depthBestScore = maximizing ? -Infinity : Infinity;

        for (const m of moves) {
          game.move(m);
          let ev;
          try { ev = minimax(depth - 1, alpha, beta, deadline, config.quiescence); }
          finally { game.undo(); }
          depthScores.push({ move: m, score: ev });

          if (maximizing ? ev > depthBestScore : ev < depthBestScore) {
            depthBestScore = ev;
            depthBest = m;
          }
          if (maximizing) alpha = Math.max(alpha, ev);
          else beta = Math.min(beta, ev);
        }

        bestMove = depthBest || bestMove;
        finalScores = depthScores;
        // move the best move to the front for better ordering next iteration
        moves = [bestMove, ...moves.filter((m) => m !== bestMove)];
      }
    } catch (e) {
      if (!(e instanceof SearchTimeout)) throw e;
      // ran out of time mid-depth; fall back to the last fully completed depth's result
    }

    if (config.randomMargin > 0 && finalScores.length > 1) {
      const bestScore = maximizing
        ? Math.max(...finalScores.map((s) => s.score))
        : Math.min(...finalScores.map((s) => s.score));
      const nearBest = finalScores.filter((s) => Math.abs(s.score - bestScore) <= config.randomMargin);
      if (nearBest.length > 0) {
        bestMove = nearBest[Math.floor(Math.random() * nearBest.length)].move;
      }
    }

    return bestMove;
  }

  function maybeTriggerAI() {
    if (mode !== "pvc") return;
    if (game.game_over()) return;
    if (game.turn() === humanColor) return;

    thinking = true;
    thinkingRow.classList.remove("hidden");
    updateStatusLine();

    setTimeout(() => {
      let move;
      try {
        move = getBestMove(difficulty);
      } catch (e) {
        const legal = game.moves({ verbose: true });
        move = legal[Math.floor(Math.random() * legal.length)];
      }
      thinking = false;
      thinkingRow.classList.add("hidden");

      if (!move) { render(); return; }

      const result = game.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
      if (result) {
        if (result.captured) {
          if (result.color === "w") capturedByWhite.push(result.captured);
          else capturedByBlack.push(result.captured);
        }
        lastMove = { from: result.from, to: result.to };
      }

      render();
      animateLastMove();

      if (game.in_checkmate() || game.in_draw() || game.in_stalemate() || game.in_threefold_repetition() || game.insufficient_material()) {
        if (result && result.captured) sfxCapture(); else sfxMove();
        setTimeout(showGameOver, 420);
        return;
      }
      if (game.in_check()) sfxCheck();
      else if (result && result.captured) sfxCapture();
      else sfxMove();
    }, 60);
  }
})();
