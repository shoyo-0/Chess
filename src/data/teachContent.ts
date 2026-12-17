import type { FamousStrategy, TeachPieceLesson } from '../types/chess';

export const PIECE_LESSONS: TeachPieceLesson[] = [
  {
    id: 'pawn',
    category: 'pieces',
    title: 'The Pawn',
    subtitle: 'The soul of chess',
    pieceSymbol: 'p',
    valueText: '1 Point',
    summary:
      'Pawns march forward one square at a time (or two squares on their very first move), but they capture one square diagonally forward.',
    rules: [
      'Moves straight forward 1 square if empty — never backward.',
      'May advance 2 squares forward on its very first move.',
      'Captures enemy pieces 1 square diagonally forward.',
      'If it reaches the far end of the board, it promotes into a Queen, Rook, Bishop, or Knight!',
    ],
    proTip:
      'Keep your pawns connected in chains so they protect each other and control central squares.',
    fen: '4k3/8/8/4p3/3P4/8/8/4K3 w - - 0 1',
    focusSquare: 'd4',
    challenge: {
      instruction: 'Capture the Black pawn diagonally by moving your pawn from d4 to e5.',
      acceptedMoves: [{ from: 'd4', to: 'e5' }],
      targetSquares: ['e5'],
      successMessage: 'Perfect! Pawns march straight ahead, but strike diagonally.',
    },
  },
  {
    id: 'rook',
    category: 'pieces',
    title: 'The Rook',
    subtitle: 'Master of open files & ranks',
    pieceSymbol: 'r',
    valueText: '5 Points',
    summary:
      'Rooks slide any number of empty squares horizontally or vertically, making them devastating on open files and the 7th rank.',
    rules: [
      'Moves straight along any rank (row) or file (column) as far as unobstructed.',
      'Cannot jump over other pieces (except during castling).',
      'Captures by landing on an enemy piece along its path.',
    ],
    proTip:
      'Connect your two Rooks after castling and place them on open files with no pawns blocking them.',
    fen: '4k3/p7/8/8/8/8/8/R3K3 w - - 0 1',
    focusSquare: 'a1',
    challenge: {
      instruction: 'Slide your Rook straight up the open a-file from a1 to capture the pawn on a7.',
      acceptedMoves: [{ from: 'a1', to: 'a7' }],
      targetSquares: ['a7'],
      successMessage: 'Clean sweep! Rooks dominate long open lanes across the entire board.',
    },
  },
  {
    id: 'knight',
    category: 'pieces',
    title: 'The Knight',
    subtitle: 'The tactical jumper',
    pieceSymbol: 'n',
    valueText: '3 Points',
    summary:
      'Knights leap in an "L" shape (2 squares in one direction, then 1 square perpendicular) and are the ONLY piece that can jump over others.',
    rules: [
      'Moves 2 squares vertically + 1 horizontally, or 2 horizontally + 1 vertically.',
      'Can jump cleanly over both friendly and enemy pieces.',
      'Always lands on the opposite square color from where it started.',
    ],
    proTip:
      '"A Knight on the rim is dim!" Knights control up to 8 squares in the center, but only 2 from a corner.',
    fen: '4k3/8/4r3/2PPP3/2PNP3/2PPP3/8/4K3 w - - 0 1',
    focusSquare: 'd4',
    challenge: {
      instruction: 'Leap right over your own pawns from d4 to capture the Black Rook on e6!',
      acceptedMoves: [{ from: 'd4', to: 'e6' }],
      targetSquares: ['e6'],
      successMessage: 'Brilliant leap! No wall of pawns can stop a Knight.',
    },
  },
  {
    id: 'bishop',
    category: 'pieces',
    title: 'The Bishop',
    subtitle: 'Long-range diagonal sniper',
    pieceSymbol: 'b',
    valueText: '3 Points',
    summary:
      'Bishops glide diagonally across any number of empty squares. Each Bishop stays on its starting square color for the entire game.',
    rules: [
      'Moves diagonally in all 4 directions as far as the path is clear.',
      'A light-squared Bishop can only ever visit light squares (and vice versa).',
      'Works best alongside its partner — the "Bishop Pair" controls both color complexes.',
    ],
    proTip:
      'Keep diagonals open so your Bishops can fire across the board from safety.',
    fen: '4k3/8/8/6n1/8/8/8/2B1K3 w - - 0 1',
    focusSquare: 'c1',
    challenge: {
      instruction: 'Snipe the Black Knight on g5 by gliding your Bishop diagonally from c1 to g5.',
      acceptedMoves: [{ from: 'c1', to: 'g5' }],
      targetSquares: ['g5'],
      successMessage: 'Bullseye! Bishops control sweeping diagonals in a single move.',
    },
  },
  {
    id: 'queen',
    category: 'pieces',
    title: 'The Queen',
    subtitle: 'The supreme powerhouse',
    pieceSymbol: 'q',
    valueText: '9 Points',
    summary:
      'The Queen combines the powers of both a Rook and a Bishop — gliding straight or diagonally in all 8 directions.',
    rules: [
      'Moves any number of unobstructed squares horizontally, vertically, or diagonally.',
      'Cannot jump over pieces.',
      'Worth 9 points — avoid bringing her out too early where minor pieces can chase her.',
    ],
    proTip:
      'Develop your Knights and Bishops first, then unleash your Queen once the center opens up.',
    fen: '4k2r/8/8/8/3Q4/8/8/4K3 w - - 0 1',
    focusSquare: 'd4',
    challenge: {
      instruction: 'Unleash the Queen diagonally from d4 all the way to h8 to capture the Rook!',
      acceptedMoves: [{ from: 'd4', to: 'h8' }],
      targetSquares: ['h8'],
      successMessage: 'Unstoppable! The Queen commands up to 27 squares from the center.',
    },
  },
  {
    id: 'king',
    category: 'pieces',
    title: 'The King',
    subtitle: 'Protect at all costs',
    pieceSymbol: 'k',
    valueText: 'Priceless',
    summary:
      'The King moves 1 square in any direction. He can never step onto an attacked square — if he is in check with no escape, it is Checkmate.',
    rules: [
      'Moves 1 square horizontally, vertically, or diagonally.',
      'Cannot move into check (any square controlled by an enemy piece).',
      'When in check, you must either Move the King, Block the attack, or Capture the attacker.',
    ],
    proTip:
      'Keep your King tucked behind pawns in the opening, then bring him into the center as a fighter in the endgame!',
    fen: '4k3/8/8/8/8/8/8/r3K3 w - - 0 1',
    focusSquare: 'e1',
    challenge: {
      instruction: 'Your King is in check from the Rook on a1! Step off the 1st rank to d2, e2, or f2.',
      acceptedMoves: [
        { from: 'e1', to: 'd2' },
        { from: 'e1', to: 'e2' },
        { from: 'e1', to: 'f2' },
      ],
      targetSquares: ['d2', 'e2', 'f2'],
      successMessage: 'Safe! Always spot the checking line and step cleanly off it.',
    },
  },
  {
    id: 'castling',
    category: 'special',
    title: 'Castling',
    subtitle: 'Two pieces in one move',
    pieceSymbol: 'k',
    valueText: 'Special Rule',
    summary:
      'Castling lets you tuck your King safely behind pawns while bringing your Rook into the center — all in a single turn.',
    rules: [
      'Neither the King nor the chosen Rook may have moved earlier in the game.',
      'All squares between them must be empty.',
      'The King cannot be in check, pass through check, or land in check.',
      'Move the King 2 squares toward the Rook — the Rook automatically hops over!',
    ],
    proTip:
      'Aim to castle within your first 8–10 moves to safeguard your King and activate your Rook.',
    fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1',
    focusSquare: 'e1',
    challenge: {
      instruction: 'Castle Kingside by moving your King 2 squares from e1 to g1!',
      acceptedMoves: [{ from: 'e1', to: 'g1' }],
      targetSquares: ['g1'],
      successMessage: 'Textbook castling! Notice how the Rook leaped smoothly to f1.',
    },
  },
  {
    id: 'en-passant',
    category: 'special',
    title: 'En Passant',
    subtitle: '"In passing" pawn capture',
    pieceSymbol: 'p',
    valueText: 'Special Rule',
    summary:
      'When an enemy pawn uses its 2-square opening dash to land right beside your pawn, you may capture it on the very next move as if it only moved 1 square.',
    rules: [
      'Your pawn must be on the 5th rank (4th rank for Black).',
      'The enemy pawn must have JUST moved 2 squares onto an adjacent file.',
      'You must capture immediately on the very next turn, or the chance disappears.',
    ],
    proTip:
      'Even experienced casual players forget En Passant — knowing it can win crucial endgames!',
    fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
    focusSquare: 'e5',
    challenge: {
      instruction: 'Black just pushed d7→d5! Capture en passant by moving e5 to d6.',
      acceptedMoves: [{ from: 'e5', to: 'd6' }],
      targetSquares: ['d6'],
      successMessage: 'Slick! You captured the Black pawn "in passing" as it tried to slip by.',
    },
  },
  {
    id: 'promotion',
    category: 'special',
    title: 'Pawn Promotion',
    subtitle: 'A humble pawn becomes royalty',
    pieceSymbol: 'q',
    valueText: 'Special Rule',
    summary:
      'When any pawn reaches the opposite edge of the board, it immediately transforms into a Queen, Rook, Bishop, or Knight.',
    rules: [
      'You can promote even if your original Queen is still on the board (you can have 2+ Queens!).',
      '95% of the time you will choose a Queen, though occasionally a Knight delivers an instant fork or avoids stalemate.',
    ],
    proTip:
      'In endgames, a single "passed pawn" with no enemy pawns in front of it is often worth an entire piece.',
    fen: 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1',
    focusSquare: 'e7',
    challenge: {
      instruction: 'March your pawn from e7 to e8 to promote it into a brand-new Queen!',
      acceptedMoves: [{ from: 'e7', to: 'e8' }],
      targetSquares: ['e8'],
      successMessage: 'Long live the Queen! Pawn promotion turns quiet endgames into victories.',
    },
  },
];

export const FAMOUS_STRATEGIES: FamousStrategy[] = [
  {
    id: 'golden-principles',
    category: 'principles',
    title: 'The 3 Golden Opening Rules',
    subtitle: 'How grandmasters start every game',
    difficulty: 'Beginner',
    side: 'w',
    summary:
      'Instead of memorizing dozens of lines, follow three timeless principles: claim the center, develop Knights & Bishops quickly, and castle your King to safety.',
    keyTakeaway:
      'Center control + rapid piece development + early castling beats random attacks every time.',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    steps: [
      {
        title: 'Starting Position',
        explanation:
          'Focus on the four central squares (d4, e4, d5, e5). Pieces placed near the center reach both sides of the board fastest.',
        highlightSquares: ['d4', 'e4', 'd5', 'e5'],
      },
      {
        from: 'e2',
        to: 'e4',
        san: '1. e4',
        title: '1. Claim the Center',
        explanation:
          'Pushing e4 immediately stakes a claim in the center and opens diagonals for both your Queen and light-squared Bishop.',
        arrow: { from: 'e2', to: 'e4' },
      },
      {
        from: 'e7',
        to: 'e5',
        san: '1... e5',
        title: 'Black Fights Back',
        explanation: 'Black mirrors the plan, preventing White from easily building a two-pawn center with d4.',
        arrow: { from: 'e7', to: 'e5' },
      },
      {
        from: 'g1',
        to: 'f3',
        san: '2. Nf3',
        title: '2. Develop With Purpose',
        explanation:
          'Knights before Bishops! Nf3 develops a piece toward the center while immediately attacking Black’s e5 pawn.',
        arrow: { from: 'g1', to: 'f3' },
      },
      {
        from: 'b8',
        to: 'c6',
        san: '2... Nc6',
        title: 'Defend While Developing',
        explanation: 'Black protects the e5 pawn cleanly while bringing a Knight into active play.',
        arrow: { from: 'b8', to: 'c6' },
      },
      {
        from: 'f1',
        to: 'c4',
        san: '3. Bc4',
        title: 'Aim at the Weakest Square (f7)',
        explanation:
          'The Bishop eyes f7 — the only square in Black’s camp defended solely by the King — and clears the way to castle!',
        highlightSquares: ['f7'],
        arrow: { from: 'f1', to: 'c4' },
      },
      {
        from: 'g8',
        to: 'f6',
        san: '3... Nf6',
        title: 'Black Develops Kingside',
        explanation: 'Black activates the kingside Knight and puts pressure on e4.',
      },
      {
        from: 'e1',
        to: 'g1',
        san: '4. O-O',
        title: '3. Castle Early!',
        explanation:
          'By move 4, White’s King is tucked behind a fortress of pawns and the Rook is ready to join the center. Textbook opening play!',
        highlightSquares: ['g1', 'f1'],
      },
    ],
  },
  {
    id: 'italian-game',
    category: 'opening',
    title: 'The Italian Game',
    subtitle: '500 years of sharp, classical chess',
    difficulty: 'Beginner',
    side: 'w',
    summary:
      'One of the oldest and most respected openings in history. White develops swiftly, targets f7, and prepares a powerful central pawn break with c3 and d4.',
    keyTakeaway:
      'Use c3 to support d4 — breaking open the center while your pieces are already aimed at the enemy King.',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    steps: [
      {
        title: 'The Classical Stage',
        explanation:
          'The Italian Game arises after 1. e4 e5 2. Nf3 Nc6 3. Bc4. Let’s walk through the main Giuoco Piano ("Quiet Game") strike.',
      },
      { from: 'e2', to: 'e4', san: '1. e4', title: '1. e4', explanation: 'Open the game and claim central space.' },
      { from: 'e7', to: 'e5', san: '1... e5', title: '1... e5', explanation: 'Black contests the center.' },
      { from: 'g1', to: 'f3', san: '2. Nf3', title: '2. Nf3', explanation: 'Develop and attack the e5 pawn.' },
      { from: 'b8', to: 'c6', san: '2... Nc6', title: '2... Nc6', explanation: 'Black defends e5 naturally.' },
      {
        from: 'f1',
        to: 'c4',
        san: '3. Bc4',
        title: '3. Bc4 — The Italian Bishop',
        explanation: 'The signature move! White’s Bishop controls the a2–g8 diagonal targeting f7.',
        highlightSquares: ['c4', 'f7'],
      },
      {
        from: 'f8',
        to: 'c5',
        san: '3... Bc5',
        title: '3... Bc5 — Giuoco Piano',
        explanation: 'Black mirrors with an active Bishop aiming at White’s f2 square.',
      },
      {
        from: 'c2',
        to: 'c3',
        san: '4. c3',
        title: '4. c3 — Preparing the Center Strike',
        explanation: 'White quietly supports the upcoming d4 push and creates an escape square on b3 for the Bishop.',
        arrow: { from: 'd2', to: 'd4' },
      },
      { from: 'g8', to: 'f6', san: '4... Nf6', title: '4... Nf6', explanation: 'Black counterattacks the e4 pawn.' },
      {
        from: 'd2',
        to: 'd4',
        san: '5. d4!',
        title: '5. d4! — Seizing the Center',
        explanation:
          'White blasts open the center with tempo against Black’s Bishop, gaining space and active lines for every piece.',
        highlightSquares: ['d4', 'e4'],
      },
    ],
  },
  {
    id: 'queens-gambit',
    category: 'opening',
    title: "The Queen's Gambit",
    subtitle: 'Strategic mastery & center domination',
    difficulty: 'Classic',
    side: 'w',
    summary:
      'White offers a flank pawn (c4) to lure Black’s central d5 pawn away. It isn’t even a true sacrifice — White can easily win the pawn back while controlling the center.',
    keyTakeaway:
      'Trading a side pawn (c-pawn) for your opponent’s central pawn (d-pawn) gives you lasting central control.',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    steps: [
      {
        title: 'A Champion’s Weapon',
        explanation:
          'Played in countless World Championships, the Queen’s Gambit leads to rich, strategic battles.',
      },
      { from: 'd2', to: 'd4', san: '1. d4', title: '1. d4', explanation: 'Control the dark central squares e5 and c5.' },
      { from: 'd7', to: 'd5', san: '1... d5', title: '1... d5', explanation: 'Black establishes an equal foothold in the center.' },
      {
        from: 'c2',
        to: 'c4',
        san: '2. c4!',
        title: "2. c4 — The Queen's Gambit",
        explanation:
          'White challenges Black’s d5 pawn immediately from the flank. If Black takes (dxc4), White builds a huge center with e4!',
        arrow: { from: 'c4', to: 'd5' },
      },
      {
        from: 'e7',
        to: 'e6',
        san: '2... e6',
        title: "2... e6 — Queen's Gambit Declined",
        explanation: 'Black solidly reinforces d5 so they can recapture with a pawn and hold the center.',
      },
      {
        from: 'b1',
        to: 'c3',
        san: '3. Nc3',
        title: '3. Nc3 — Adding Pressure',
        explanation: 'Develops naturally while piling more pressure onto d5.',
      },
      { from: 'g8', to: 'f6', san: '3... Nf6', title: '3... Nf6', explanation: 'Black adds another defender to d5.' },
      {
        from: 'c1',
        to: 'g5',
        san: '4. Bg5',
        title: '4. Bg5 — Pinning the Defender!',
        explanation:
          'White pins the f6 Knight to Black’s Queen, undermining its defense of d5. A classic strategic squeeze!',
        arrow: { from: 'g5', to: 'd8' },
      },
    ],
  },
  {
    id: 'sicilian-defense',
    category: 'opening',
    title: 'The Sicilian Defense',
    subtitle: "Black's fiercest counterattack vs 1. e4",
    difficulty: 'Intermediate',
    side: 'b',
    summary:
      'Instead of symmetrically copying 1. e4 with e5, Black replies 1... c5 — creating an imbalanced, dynamic fight for the win with the Black pieces.',
    keyTakeaway:
      'By trading a c-pawn for White’s d-pawn, Black gains an extra central pawn and an open c-file for counterplay.',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    steps: [
      {
        title: 'Fighting for the Win as Black',
        explanation:
          'The Sicilian Defense is the most popular top-level response to 1. e4 because it avoids dull symmetry.',
      },
      { from: 'e2', to: 'e4', san: '1. e4', title: '1. e4', explanation: 'White opens with the King’s pawn.' },
      {
        from: 'c7',
        to: 'c5',
        san: '1... c5!',
        title: '1... c5 — The Sicilian!',
        explanation: 'Black immediately fights for d4 from the flank, refusing to mirror White.',
        highlightSquares: ['c5', 'd4'],
      },
      { from: 'g1', to: 'f3', san: '2. Nf3', title: '2. Nf3', explanation: 'White prepares to break with d4.' },
      { from: 'd7', to: 'd6', san: '2... d6', title: '2... d6', explanation: 'Controls e5 and opens the light-squared Bishop.' },
      { from: 'd2', to: 'd4', san: '3. d4', title: '3. d4 — Open Sicilian', explanation: 'White opens the center for active piece play.' },
      {
        from: 'c5',
        to: 'd4',
        san: '3... cxd4',
        title: '3... cxd4 — The Key Trade',
        explanation: 'Black gladly trades a flank pawn for White’s central d-pawn and opens the c-file!',
      },
      { from: 'f3', to: 'd4', san: '4. Nxd4', title: '4. Nxd4', explanation: 'White centralizes the Knight.' },
      {
        from: 'g8',
        to: 'f6',
        san: '4... Nf6',
        title: '4... Nf6 — Counterattacking e4',
        explanation: 'Black develops with tempo by attacking e4, launching a rich, sharp middlegame.',
        arrow: { from: 'f6', to: 'e4' },
      },
    ],
  },
  {
    id: 'london-system',
    category: 'opening',
    title: 'The London System',
    subtitle: 'Rock-solid pyramid setup for beginners',
    difficulty: 'Beginner',
    side: 'w',
    summary:
      'A reliable, easy-to-learn system for White. Regardless of what Black plays, White builds a sturdy pawn triangle (d4-e3-c3) with the dark-squared Bishop outside the chain on f4.',
    keyTakeaway:
      'Always develop the Bishop to f4 BEFORE playing e3 so it never gets trapped behind your own pawns!',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    steps: [
      {
        title: 'The Unshakeable Pyramid',
        explanation: 'Loved by beginners and grandmasters alike, the London System gives White a clear plan every game.',
      },
      { from: 'd2', to: 'd4', san: '1. d4', title: '1. d4', explanation: 'Claim the center.' },
      { from: 'd7', to: 'd5', san: '1... d5', title: '1... d5', explanation: 'Black mirrors in the center.' },
      {
        from: 'c1',
        to: 'f4',
        san: '2. Bf4!',
        title: '2. Bf4 — The London Bishop',
        explanation: 'Get the dark-squared Bishop OUTSIDE the pawn chain before closing the door with e3.',
        highlightSquares: ['f4'],
      },
      { from: 'g8', to: 'f6', san: '2... Nf6', title: '2... Nf6', explanation: 'Black develops kingside.' },
      {
        from: 'e2',
        to: 'e3',
        san: '3. e3',
        title: '3. e3 — Building the Triangle',
        explanation: 'Reinforces d4 and opens the f1 Bishop’s diagonal.',
      },
      { from: 'e7', to: 'e6', san: '3... e6', title: '3... e6', explanation: 'Black prepares Bd6.' },
      { from: 'g1', to: 'f3', san: '4. Nf3', title: '4. Nf3', explanation: 'Controls the key e5 outpost.' },
      { from: 'f8', to: 'd6', san: '4... Bd6', title: '4... Bd6', explanation: 'Black challenges White’s London Bishop.' },
      {
        from: 'f4',
        to: 'g3',
        san: '5. Bg3',
        title: '5. Bg3 — Smart Retreat',
        explanation:
          'If Black captures on g3, White recaptures hxg3 and gets a super-active open h-file for the Rook!',
        highlightSquares: ['g3', 'h1'],
      },
    ],
  },
  {
    id: 'scholars-mate',
    category: 'opening',
    title: "Scholar's Mate (4-Move Trap)",
    subtitle: 'Know the trap — and never fall for it!',
    difficulty: 'Beginner',
    side: 'w',
    summary:
      'Every new chess player encounters the 4-move checkmate on f7. Seeing how it works teaches you how to spot early Queen threats and defend calmly.',
    keyTakeaway:
      'Against early Qh5 attacks, defend e5 with Nc6 FIRST, then kick the Queen away with g6 — never play Nf6 blindly!',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    steps: [
      {
        title: 'The Famous 4-Move Checkmate',
        explanation: 'Watch how White gangs up on the vulnerable f7 square with both the Queen and Bishop.',
        highlightSquares: ['f7'],
      },
      { from: 'e2', to: 'e4', san: '1. e4', title: '1. e4', explanation: 'Opens lines for the Queen and Bishop.' },
      { from: 'e7', to: 'e5', san: '1... e5', title: '1... e5', explanation: 'Standard reply.' },
      {
        from: 'd1',
        to: 'h5',
        san: '2. Qh5',
        title: '2. Qh5 — Early Queen Strike',
        explanation: 'White attacks e5 AND eyes f7. Best defense for Black is 2... Nc6!',
        arrow: { from: 'h5', to: 'e5' },
      },
      { from: 'b8', to: 'c6', san: '2... Nc6', title: '2... Nc6 — Good Defense So Far', explanation: 'Black protects e5 properly.' },
      {
        from: 'f1',
        to: 'c4',
        san: '3. Bc4',
        title: '3. Bc4 — Threatening Checkmate!',
        explanation: 'Now BOTH the Queen and Bishop aim at f7! Black MUST play 3... g6 here to block the Queen.',
        highlightSquares: ['f7'],
      },
      {
        from: 'g8',
        to: 'f6',
        san: '3... Nf6??',
        title: '3... Nf6?? — The Fatal Blunder',
        explanation: 'Black attacks the Queen but forgets to guard f7!',
      },
      {
        from: 'h5',
        to: 'f7',
        san: '4. Qxf7#',
        title: '4. Qxf7# — Checkmate!',
        explanation:
          'The King cannot capture the Queen because White’s Bishop on c4 protects her. Remember: play 3... g6 to crush this trap!',
        highlightSquares: ['f7', 'c4'],
      },
    ],
  },
  {
    id: 'knight-fork',
    category: 'tactic',
    title: 'The Royal Knight Fork',
    subtitle: 'Attack King & Queen in one jump',
    difficulty: 'Beginner',
    side: 'w',
    summary:
      'A Fork happens when one piece attacks two valuable enemy targets at the same time. A Knight fork against the King and Queen ("Royal Fork") is chess’s most famous tactic.',
    keyTakeaway:
      'Always watch out when your King and Queen stand on the same square color — a single Knight can fork them both!',
    startFen: '4k3/1q6/8/5N2/8/8/8/4K3 w - - 0 1',
    steps: [
      {
        title: 'Spot the Royal Fork',
        explanation:
          'Black’s King (e8) and Queen (b7) are both on light squares. Can White’s Knight on f5 leap to a dark square that attacks both at once?',
        highlightSquares: ['e8', 'b7'],
      },
      {
        from: 'f5',
        to: 'd6',
        san: '1. Nd6+!',
        title: '1. Nd6+! — Royal Fork!',
        explanation:
          'BOOM! From d6, the Knight checks the Black King on e8 AND attacks the Black Queen on b7 simultaneously.',
        highlightSquares: ['d6', 'e8', 'b7'],
        arrow: { from: 'f5', to: 'd6' },
      },
      {
        from: 'e8',
        to: 'd8',
        san: '1... Kd8',
        title: '1... Kd8 — Forced to Save the King',
        explanation: 'Because the King is in check, Black has no time to rescue the Queen.',
      },
      {
        from: 'd6',
        to: 'b7',
        san: '2. Nxb7',
        title: '2. Nxb7 — Winning the Queen!',
        explanation: 'White scoops up the Queen for free. Look for Knight forks in every tactical position!',
        arrow: { from: 'd6', to: 'b7' },
      },
    ],
  },
  {
    id: 'pin-and-backrank',
    category: 'tactic',
    title: 'Back-Rank Checkmate Combo',
    subtitle: 'Deflect the defender & strike the 8th rank',
    difficulty: 'Classic',
    side: 'w',
    summary:
      'When a castled King is walled in by its own three pawns, a Rook or Queen reaching the back rank delivers instant checkmate. Watch how a Queen sacrifice clears the last defender!',
    keyTakeaway:
      'Always give your castled King a breathing square ("luft" like h3/h6) in the endgame, and watch for back-rank sacrifices!',
    startFen: 'r2r2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1',
    steps: [
      {
        title: 'A Trapped King on the Back Rank',
        explanation:
          'Look at Black’s King on g8 — its own pawns on f7, g7, and h7 form a prison! Only Black’s Rooks guard the 8th rank.',
        highlightSquares: ['g8', 'f7', 'g7', 'h7'],
      },
      {
        from: 'd2',
        to: 'd8',
        san: '1. Qxd8+!!',
        title: '1. Qxd8+!! — Queen Sacrifice!',
        explanation:
          'White sacrifices the Queen to blast away the first defender with check! Black has only one legal response.',
        arrow: { from: 'd2', to: 'd8' },
      },
      {
        from: 'a8',
        to: 'd8',
        san: '1... Rxd8',
        title: '1... Rxd8 — Forced Recapture',
        explanation: 'Black must recapture with the second Rook — leaving no more defenders on the back rank.',
      },
      {
        from: 'd1',
        to: 'd8',
        san: '2. Rxd8#',
        title: '2. Rxd8# — Back-Rank Checkmate!',
        explanation:
          'Checkmate! White’s Rook finishes the job on d8 while Black’s pawns trap their own King.',
        highlightSquares: ['d8', 'g8'],
        arrow: { from: 'd1', to: 'd8' },
      },
    ],
  },
];
