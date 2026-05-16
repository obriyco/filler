// ==================== FILLER GAME ENGINE ====================

export const ROWS = 27;
export const COLS = 36;
export const NUM_COLORS = 6;
export const TOTAL_CELLS = ROWS * COLS;

export const COLORS = [
  '#ef4444', // Red
  '#3b82f6', // Blue
  '#22c55e', // Green
  '#eab308', // Yellow
  '#a855f7', // Purple
  '#f97316', // Orange
];

export const COLORS_DARK = [
  '#dc2626',
  '#2563eb',
  '#16a34a',
  '#ca8a04',
  '#9333ea',
  '#ea580c',
];

export const COLOR_NAMES = [
  'Красный', 'Синий', 'Зелёный', 'Жёлтый', 'Фиолетовый', 'Оранжевый'
];

// ==================== TYPES ====================

export interface GameState {
  grid: number[][];
  playerCells: boolean[][];
  aiCells: boolean[][];
  playerColor: number;
  aiColor: number;
  currentTurn: 'player' | 'ai';
  gameOver: boolean;
  playerScore: number;
  aiScore: number;
  winner: 'player' | 'ai' | 'draw' | null;
}

// ==================== HEX GRID NEIGHBORS ====================

const EVEN_ROW_DIRS = [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]];
const ODD_ROW_DIRS  = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]];

// Precompute neighbor lists
const neighborsCache: [number, number][][][] = [];
for (let r = 0; r < ROWS; r++) {
  neighborsCache[r] = [];
  for (let c = 0; c < COLS; c++) {
    const dirs = r % 2 === 0 ? EVEN_ROW_DIRS : ODD_ROW_DIRS;
    const neighbors: [number, number][] = [];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
        neighbors.push([nr, nc]);
      }
    }
    neighborsCache[r][c] = neighbors;
  }
}

export function getNeighbors(r: number, c: number): [number, number][] {
  return neighborsCache[r][c];
}

// ==================== FLAT GRID HELPERS ====================
// Use Uint8Array for fast board operations

function flattenBool(cells: boolean[][]): Uint8Array {
  const flat = new Uint8Array(TOTAL_CELLS);
  for (let r = 0; r < ROWS; r++) {
    const base = r * COLS;
    for (let c = 0; c < COLS; c++) {
      if (cells[r][c]) flat[base + c] = 1;
    }
  }
  return flat;
}

function flattenGrid(grid: number[][]): Uint8Array {
  const flat = new Uint8Array(TOTAL_CELLS);
  for (let r = 0; r < ROWS; r++) {
    const base = r * COLS;
    for (let c = 0; c < COLS; c++) {
      flat[base + c] = grid[r][c];
    }
  }
  return flat;
}

// Precompute flat neighbor indices
const flatNeighbors: number[][] = new Array(TOTAL_CELLS);
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const idx = r * COLS + c;
    flatNeighbors[idx] = neighborsCache[r][c].map(([nr, nc]) => nr * COLS + nc);
  }
}

// ==================== BFS FLOOD FILL (fast) ====================

function bfsFloodExpand(
  flatGrid: Uint8Array,
  myCells: Uint8Array,
  otherCells: Uint8Array,
  color: number
): void {
  const queue: number[] = [];

  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (myCells[i] || otherCells[i]) continue;
    if (flatGrid[i] !== color) continue;
    const nb = flatNeighbors[i];
    for (let j = 0; j < nb.length; j++) {
      if (myCells[nb[j]]) {
        myCells[i] = 1;
        queue.push(i);
        break;
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const nb = flatNeighbors[cur];
    for (let j = 0; j < nb.length; j++) {
      const ni = nb[j];
      if (myCells[ni] || otherCells[ni]) continue;
      if (flatGrid[ni] !== color) continue;
      myCells[ni] = 1;
      queue.push(ni);
    }
  }
}

// ==================== ENCIRCLEMENT CAPTURE ====================
// Find connected components of unclaimed cells.
// If a component borders ONLY one player's territory (not the other's),
// all cells in that component are captured by that player.

function captureEnclosed(
  playerCells: Uint8Array,
  aiCells: Uint8Array
): void {
  const visited = new Uint8Array(TOTAL_CELLS);

  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (playerCells[i] || aiCells[i] || visited[i]) continue;

    // BFS to find connected component of unclaimed cells
    const component: number[] = [];
    const queue: number[] = [i];
    visited[i] = 1;
    let head = 0;

    let touchesPlayer = false;
    let touchesAi = false;

    while (head < queue.length) {
      const cur = queue[head++];
      component.push(cur);

      const nb = flatNeighbors[cur];
      for (let j = 0; j < nb.length; j++) {
        const ni = nb[j];
        if (playerCells[ni]) { touchesPlayer = true; continue; }
        if (aiCells[ni]) { touchesAi = true; continue; }
        if (visited[ni]) continue;
        visited[ni] = 1;
        queue.push(ni);
      }
    }

    // If this group only touches one player, capture it
    if (touchesPlayer && !touchesAi) {
      for (let k = 0; k < component.length; k++) {
        playerCells[component[k]] = 1;
      }
    } else if (touchesAi && !touchesPlayer) {
      for (let k = 0; k < component.length; k++) {
        aiCells[component[k]] = 1;
      }
    }
  }
}

// ==================== GAME INITIALIZATION ====================

export function createInitialState(): GameState {
  const grid: number[][] = [];
  for (let r = 0; r < ROWS; r++) {
    grid[r] = [];
    for (let c = 0; c < COLS; c++) {
      grid[r][c] = Math.floor(Math.random() * NUM_COLORS);
    }
  }

  const pr = ROWS - 1, pc = 0;
  const ar = 0, ac = COLS - 1;

  while (grid[pr][pc] === grid[ar][ac]) {
    grid[ar][ac] = (grid[ar][ac] + 1) % NUM_COLORS;
  }

  const playerCells = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const aiCells = Array.from({ length: ROWS }, () => Array(COLS).fill(false));

  playerCells[pr][pc] = true;
  aiCells[ar][ac] = true;

  // Initial flood fill
  const fg = flattenGrid(grid);
  const fp = flattenBool(playerCells);
  const fa = flattenBool(aiCells);
  bfsFloodExpand(fg, fp, fa, grid[pr][pc]);
  bfsFloodExpand(fg, fa, fp, grid[ar][ac]);

  // Encirclement check — edge case where initial flood creates enclosed pockets
  captureEnclosed(fp, fa);

  // Copy back
  for (let r = 0; r < ROWS; r++) {
    const base = r * COLS;
    for (let c = 0; c < COLS; c++) {
      playerCells[r][c] = fp[base + c] === 1;
      aiCells[r][c] = fa[base + c] === 1;
    }
  }

  let ps = 0, as_ = 0;
  for (let i = 0; i < TOTAL_CELLS; i++) { if (fp[i]) ps++; if (fa[i]) as_++; }

  return {
    grid, playerCells, aiCells,
    playerColor: grid[pr][pc],
    aiColor: grid[ar][ac],
    currentTurn: 'player',
    gameOver: false,
    playerScore: ps,
    aiScore: as_,
    winner: null,
  };
}

// ==================== MAKE MOVE ====================

export function makeMove(state: GameState, who: 'player' | 'ai', color: number): GameState {
  const grid = state.grid.map(r => [...r]);
  const playerCells = state.playerCells.map(r => [...r]);
  const aiCells = state.aiCells.map(r => [...r]);

  const myCells2d = who === 'player' ? playerCells : aiCells;
  const otherCells2d = who === 'player' ? aiCells : playerCells;

  // Recolor owned cells
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (myCells2d[r][c]) grid[r][c] = color;
    }
  }

  // Fast BFS flood fill
  const fg = flattenGrid(grid);
  const fm = flattenBool(myCells2d);
  const fo = flattenBool(otherCells2d);
  bfsFloodExpand(fg, fm, fo, color);

  // Encirclement capture: assign flat arrays to the correct player/ai roles
  const fpEnc = who === 'player' ? fm : fo;
  const faEnc = who === 'player' ? fo : fm;
  captureEnclosed(fpEnc, faEnc);

  // Copy back both players (encirclement can affect either side)
  for (let r = 0; r < ROWS; r++) {
    const base = r * COLS;
    for (let c = 0; c < COLS; c++) {
      playerCells[r][c] = fpEnc[base + c] === 1;
      aiCells[r][c] = faEnc[base + c] === 1;
    }
  }

  let ps = 0, as_ = 0;
  for (let i = 0; i < TOTAL_CELLS; i++) { if (fpEnc[i]) ps++; if (faEnc[i]) as_++; }

  const totalClaimed = ps + as_;
  const gameOver = totalClaimed >= TOTAL_CELLS;

  let winner: 'player' | 'ai' | 'draw' | null = null;
  if (gameOver) {
    if (ps > as_) winner = 'player';
    else if (as_ > ps) winner = 'ai';
    else winner = 'draw';
  }

  return {
    grid, playerCells, aiCells,
    playerColor: who === 'player' ? color : state.playerColor,
    aiColor: who === 'ai' ? color : state.aiColor,
    currentTurn: who === 'player' ? 'ai' : 'player',
    gameOver,
    playerScore: ps,
    aiScore: as_,
    winner,
  };
}

// ==================== FAST INTERNAL MOVE (flat arrays) ====================

interface FlatState {
  grid: Uint8Array;
  myCells: Uint8Array;
  otherCells: Uint8Array;
  myColor: number;
  otherColor: number;
  myScore: number;
  otherScore: number;
}

function makeFlatState(state: GameState, who: 'player' | 'ai'): FlatState {
  const isAi = who === 'ai';
  return {
    grid: flattenGrid(state.grid),
    myCells: flattenBool(isAi ? state.aiCells : state.playerCells),
    otherCells: flattenBool(isAi ? state.playerCells : state.aiCells),
    myColor: isAi ? state.aiColor : state.playerColor,
    otherColor: isAi ? state.playerColor : state.aiColor,
    myScore: isAi ? state.aiScore : state.playerScore,
    otherScore: isAi ? state.playerScore : state.aiScore,
  };
}

function flatMove(fs: FlatState, color: number): FlatState {
  const grid = new Uint8Array(fs.grid);
  const myCells = new Uint8Array(fs.myCells);
  const otherCells = fs.otherCells; // not modified by BFS — safe to share

  // Recolor
  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (myCells[i]) grid[i] = color;
  }

  // BFS expand (no encirclement here — too expensive for search; evaluation handles it)
  bfsFloodExpand(grid, myCells, otherCells, color);

  let myScore = 0;
  for (let i = 0; i < TOTAL_CELLS; i++) { if (myCells[i]) myScore++; }

  return {
    grid,
    myCells,
    otherCells,
    myColor: color,
    otherColor: fs.otherColor,
    myScore,
    otherScore: fs.otherScore,
  };
}

// Swap perspective
function swapFlat(fs: FlatState): FlatState {
  return {
    grid: fs.grid,
    myCells: new Uint8Array(fs.otherCells),
    otherCells: fs.myCells,
    myColor: fs.otherColor,
    otherColor: fs.myColor,
    myScore: fs.otherScore,
    otherScore: fs.myScore,
  };
}

function flatMoveSwap(fs: FlatState, color: number): FlatState {
  // Make opponent's move: swap, move, swap back
  const oppView = swapFlat(fs);
  const afterMove = flatMove(oppView, color);
  return swapFlat(afterMove);
}

function getAvailableFlat(myColor: number, otherColor: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < NUM_COLORS; i++) {
    if (i !== myColor && i !== otherColor) result.push(i);
  }
  return result;
}

// ==================== AVAILABLE COLORS ====================

export function getAvailableColors(state: GameState): number[] {
  const result: number[] = [];
  for (let i = 0; i < NUM_COLORS; i++) {
    if (i !== state.playerColor && i !== state.aiColor) result.push(i);
  }
  return result;
}

// ==================== CHECK STALEMATE ====================

export function checkStalemate(state: GameState): boolean {
  if (state.gameOver) return false;
  const available = getAvailableColors(state);

  for (const color of available) {
    const s1 = makeMove(state, 'player', color);
    if (s1.playerScore > state.playerScore) return false;
    const s2 = makeMove(state, 'ai', color);
    if (s2.aiScore > state.aiScore) return false;
  }
  return true;
}

// ==================== AI ENGINE ====================
// Professional-level AI with:
// 1. BFS Voronoi territory estimation
// 2. Frontier cluster analysis
// 3. Color potential scoring
// 4. Multi-ply greedy beam search
// 5. Minimax with alpha-beta for endgame
// 6. Opponent denial strategy

// ---------- Voronoi Territory Estimation ----------
// BFS from both territories simultaneously.
// Cells reached first by AI are "AI territory", by player are "player territory".
// Contested cells (same distance) split in value.

function voronoiEstimate(
  _grid: Uint8Array,
  myCells: Uint8Array,
  otherCells: Uint8Array
): [number, number, number] {
  // Returns [myTerritory, otherTerritory, contested]
  const dist = new Int16Array(TOTAL_CELLS);
  const owner = new Int8Array(TOTAL_CELLS); // 0=unclaimed, 1=my, 2=other, 3=contested
  dist.fill(-1);

  const queue: number[] = [];
  let head = 0;

  // Seed BFS from owned cells
  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (myCells[i]) {
      dist[i] = 0;
      owner[i] = 1;
      queue.push(i);
    } else if (otherCells[i]) {
      dist[i] = 0;
      owner[i] = 2;
      queue.push(i);
    }
  }

  while (head < queue.length) {
    const cur = queue[head++];
    const d = dist[cur];
    const o = owner[cur];
    const nb = flatNeighbors[cur];

    for (let j = 0; j < nb.length; j++) {
      const ni = nb[j];
      if (dist[ni] === -1) {
        dist[ni] = d + 1;
        owner[ni] = o;
        queue.push(ni);
      } else if (dist[ni] === d + 1 && owner[ni] !== o && owner[ni] !== 3) {
        owner[ni] = 3; // contested
      }
    }
  }

  let my = 0, other = 0, contested = 0;
  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (owner[i] === 1) my++;
    else if (owner[i] === 2) other++;
    else if (owner[i] === 3) contested++;
  }
  return [my, other, contested];
}

// ---------- Frontier & Color Analysis ----------

interface FrontierAnalysis {
  frontierCount: number;
  colorCounts: number[];      // how many frontier cells of each color
  clusterBonus: number;       // bonus for large same-color clusters at border
  exclusiveFrontier: number;  // frontier cells NOT adjacent to opponent
}

function analyzeFrontier(
  grid: Uint8Array,
  myCells: Uint8Array,
  otherCells: Uint8Array
): FrontierAnalysis {
  const colorCounts = new Array(NUM_COLORS).fill(0);
  let frontierCount = 0;
  let exclusiveFrontier = 0;

  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (myCells[i] || otherCells[i]) continue;

    const nb = flatNeighbors[i];
    let adjMy = false, adjOther = false;
    for (let j = 0; j < nb.length; j++) {
      if (myCells[nb[j]]) adjMy = true;
      if (otherCells[nb[j]]) adjOther = true;
    }

    if (adjMy) {
      frontierCount++;
      colorCounts[grid[i]]++;
      if (!adjOther) exclusiveFrontier++;
    }
  }

  // Cluster bonus: reward having large groups of same color at frontier
  // The max color count squared gives a bonus for concentration
  let clusterBonus = 0;
  for (let c = 0; c < NUM_COLORS; c++) {
    if (colorCounts[c] > 0) {
      clusterBonus += colorCounts[c] * colorCounts[c];
    }
  }
  clusterBonus = Math.sqrt(clusterBonus);

  return { frontierCount, colorCounts, clusterBonus, exclusiveFrontier };
}

// ---------- Encirclement Potential Estimation ----------
// Lightweight check: count unclaimed connected components and estimate
// how close each is to being fully enclosed by one side.

function estimateEncirclement(
  myCells: Uint8Array,
  otherCells: Uint8Array
): [number, number] {
  // Returns [myEnclosedEstimate, otherEnclosedEstimate]
  const visited = new Uint8Array(TOTAL_CELLS);
  let myEnclosed = 0;
  let otherEnclosed = 0;

  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (myCells[i] || otherCells[i] || visited[i]) continue;

    // BFS to find component
    const queue: number[] = [i];
    visited[i] = 1;
    let head = 0;
    let size = 0;
    let myBorders = 0;
    let otherBorders = 0;
    let totalBorders = 0;

    while (head < queue.length) {
      const cur = queue[head++];
      size++;
      const nb = flatNeighbors[cur];
      for (let j = 0; j < nb.length; j++) {
        const ni = nb[j];
        if (myCells[ni]) { myBorders++; totalBorders++; continue; }
        if (otherCells[ni]) { otherBorders++; totalBorders++; continue; }
        if (visited[ni]) continue;
        visited[ni] = 1;
        queue.push(ni);
      }
    }

    if (totalBorders === 0) continue;

    // Fully enclosed
    if (myBorders > 0 && otherBorders === 0) {
      myEnclosed += size;
    } else if (otherBorders > 0 && myBorders === 0) {
      otherEnclosed += size;
    } else {
      // Partially enclosed — credit proportionally to dominance
      const myRatio = myBorders / totalBorders;
      const otherRatio = otherBorders / totalBorders;
      // Only reward near-encirclements (>75% border dominance)
      if (myRatio > 0.75) {
        myEnclosed += size * (myRatio - 0.5);
      }
      if (otherRatio > 0.75) {
        otherEnclosed += size * (otherRatio - 0.5);
      }
    }
  }

  return [myEnclosed, otherEnclosed];
}

// ---------- Fast Evaluation (for deep minimax leaves) ----------

function evaluateFast(fs: FlatState): number {
  const scoreDiff = fs.myScore - fs.otherScore;

  // Single-pass frontier analysis — combined for both sides
  let myFrontier = 0, otherFrontier = 0;
  let myExclusive = 0, otherExclusive = 0;
  const myColorCounts = new Uint16Array(NUM_COLORS);
  const otherColorCounts = new Uint16Array(NUM_COLORS);

  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (fs.myCells[i] || fs.otherCells[i]) continue;
    const nb = flatNeighbors[i];
    let adjMy = false, adjOther = false;
    for (let j = 0; j < nb.length; j++) {
      if (fs.myCells[nb[j]]) adjMy = true;
      else if (fs.otherCells[nb[j]]) adjOther = true;
    }
    const col = fs.grid[i];
    if (adjMy) {
      myFrontier++;
      myColorCounts[col]++;
      if (!adjOther) myExclusive++;
    }
    if (adjOther) {
      otherFrontier++;
      otherColorCounts[col]++;
      if (!adjMy) otherExclusive++;
    }
  }

  // Best capture & potential for each side
  let myBest = 0, otherBest = 0, myPot = 0, otherPot = 0;
  for (let c = 0; c < NUM_COLORS; c++) {
    if (c !== fs.myColor && c !== fs.otherColor) {
      if (myColorCounts[c] > myBest) myBest = myColorCounts[c];
      myPot += myColorCounts[c];
    }
    if (c !== fs.otherColor && c !== fs.myColor) {
      if (otherColorCounts[c] > otherBest) otherBest = otherColorCounts[c];
      otherPot += otherColorCounts[c];
    }
  }

  return (
    scoreDiff * 12
    + (myFrontier - otherFrontier) * 2
    + (myExclusive - otherExclusive) * 3
    + (myBest - otherBest) * 2.5
    + (myPot - otherPot) * 1.5
  );
}

// ---------- Full Evaluation (for top-level move comparison) ----------

function evaluateFull(fs: FlatState): number {
  const scoreDiff = fs.myScore - fs.otherScore;

  const [myTerr, otherTerr, contested] = voronoiEstimate(fs.grid, fs.myCells, fs.otherCells);

  const myFrontier = analyzeFrontier(fs.grid, fs.myCells, fs.otherCells);
  const otherFrontier = analyzeFrontier(fs.grid, fs.otherCells, fs.myCells);

  const myAvail = getAvailableFlat(fs.myColor, fs.otherColor);
  const otherAvail = getAvailableFlat(fs.otherColor, fs.myColor);

  let myBestCapture = 0;
  for (const c of myAvail) {
    if (myFrontier.colorCounts[c] > myBestCapture) myBestCapture = myFrontier.colorCounts[c];
  }
  let otherBestCapture = 0;
  for (const c of otherAvail) {
    if (otherFrontier.colorCounts[c] > otherBestCapture) otherBestCapture = otherFrontier.colorCounts[c];
  }

  let myColorDiversity = 0, otherColorDiversity = 0;
  for (let c = 0; c < NUM_COLORS; c++) {
    if (myFrontier.colorCounts[c] > 0 && c !== fs.myColor && c !== fs.otherColor) myColorDiversity++;
    if (otherFrontier.colorCounts[c] > 0 && c !== fs.myColor && c !== fs.otherColor) otherColorDiversity++;
  }

  let myPotential = 0, otherPotential = 0;
  for (const c of myAvail) myPotential += myFrontier.colorCounts[c];
  for (const c of otherAvail) otherPotential += otherFrontier.colorCounts[c];

  const [myEnc, otherEnc] = estimateEncirclement(fs.myCells, fs.otherCells);

  return (
    scoreDiff * 12
    + (myTerr - otherTerr) * 4
    + contested * 0.5
    + (myFrontier.frontierCount - otherFrontier.frontierCount) * 2
    + (myFrontier.exclusiveFrontier - otherFrontier.exclusiveFrontier) * 3
    + (myFrontier.clusterBonus - otherFrontier.clusterBonus) * 1.5
    + (myBestCapture - otherBestCapture) * 2.5
    + (myColorDiversity - otherColorDiversity) * 4
    + (myPotential - otherPotential) * 1.5
    + (myEnc - otherEnc) * 8
  );
}

// ---------- Fast capture count ----------

function countCapturesFlat(
  grid: Uint8Array,
  myCells: Uint8Array,
  otherCells: Uint8Array,
  color: number
): number {
  let count = 0;
  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (myCells[i] || otherCells[i]) continue;
    if (grid[i] !== color) continue;
    const nb = flatNeighbors[i];
    for (let j = 0; j < nb.length; j++) {
      if (myCells[nb[j]]) { count++; break; }
    }
  }
  return count;
}

// ---------- Move scoring for ordering ----------

function scoreMoveForOrdering(fs: FlatState, color: number): number {
  // Quick heuristic: captures + bonus for blocking opponent
  const captures = countCapturesFlat(fs.grid, fs.myCells, fs.otherCells, color);

  // How many of opponent's frontier cells have this color (blocking potential)
  let blocking = 0;
  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (fs.myCells[i] || fs.otherCells[i]) continue;
    if (fs.grid[i] !== color) continue;
    const nb = flatNeighbors[i];
    for (let j = 0; j < nb.length; j++) {
      if (fs.otherCells[nb[j]]) { blocking++; break; }
    }
  }

  return captures * 3 + blocking;
}

function sortMovesFlat(fs: FlatState, colors: number[]): number[] {
  const scored = colors.map(color => ({
    color,
    score: scoreMoveForOrdering(fs, color)
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.map(s => s.color);
}

// ---------- Minimax with Alpha-Beta ----------

function minimax(
  fs: FlatState,
  depth: number,
  alpha: number,
  beta: number,
  isMyTurn: boolean,
): number {
  if (depth === 0 || fs.myScore + fs.otherScore >= TOTAL_CELLS) {
    return evaluateFast(fs);
  }

  const available = getAvailableFlat(
    isMyTurn ? fs.myColor : fs.otherColor,
    isMyTurn ? fs.otherColor : fs.myColor
  );

  if (isMyTurn) {
    const sorted = sortMovesFlat(fs, available);
    let maxVal = -Infinity;
    for (const color of sorted) {
      const next = flatMove(fs, color);
      const val = minimax(next, depth - 1, alpha, beta, false);
      if (val > maxVal) maxVal = val;
      if (maxVal > alpha) alpha = maxVal;
      if (beta <= alpha) break;
    }
    return maxVal;
  } else {
    // Opponent's turn — swap perspective, move, swap back
    const sorted = sortMovesFlat(swapFlat(fs), available);
    let minVal = Infinity;
    for (const color of sorted) {
      const next = flatMoveSwap(fs, color);
      const val = minimax(next, depth - 1, alpha, beta, true);
      if (val < minVal) minVal = val;
      if (minVal < beta) beta = minVal;
      if (beta <= alpha) break;
    }
    return minVal;
  }
}

// ---------- Greedy Beam Search ----------
// Searches AI-only moves to greater depth, then evaluates.
// This lets AI plan multi-step combos that minimax can't reach.

function greedyBeamScore(fs: FlatState, beamWidth: number, depth: number): number {
  if (depth === 0 || fs.myScore + fs.otherScore >= TOTAL_CELLS) {
    return evaluateFast(fs);
  }

  const available = getAvailableFlat(fs.myColor, fs.otherColor);
  const sorted = sortMovesFlat(fs, available);

  // Take top beamWidth moves
  const beam = sorted.slice(0, beamWidth);
  let best = -Infinity;

  for (const color of beam) {
    const next = flatMove(fs, color);
    const val = greedyBeamScore(next, Math.max(2, beamWidth - 1), depth - 1);
    if (val > best) best = val;
  }

  return best;
}

// ---------- AI Reasoning Export ----------

export interface MoveCandidate {
  color: number;
  captures: number;
  minimaxScore: number;
  beamScore: number;
  combinedScore: number;
  blocksOpponent: boolean;
  blockedCells: number;
}

export interface AIReasoning {
  chosenColor: number;
  remaining: number;
  phase: 'opening' | 'midgame' | 'endgame';
  minimaxDepth: number;
  beamDepth: number;
  candidates: MoveCandidate[];
  bestMinimaxColor: number;
  bestBeamColor: number;
  strategiesAgree: boolean;
  oppBestColor: number;
  oppBestCaptures: number;
  chosenBlocksOpponent: boolean;
  myFrontierCount: number;
  oppFrontierCount: number;
  voronoiMy: number;
  voronoiOpp: number;
  voronoiContested: number;
  capturedThisMove: number;
  confidence: 'high' | 'medium' | 'low';
}

// ---------- Main AI Function ----------

export function getAIMove(state: GameState): { color: number; reasoning: AIReasoning } {
  const available = getAvailableColors(state);
  if (available.length === 0) {
    return { color: state.aiColor, reasoning: emptyReasoning(state.aiColor, state) };
  }
  if (available.length === 1) {
    return { color: available[0], reasoning: emptyReasoning(available[0], state) };
  }

  const remaining = TOTAL_CELLS - state.playerScore - state.aiScore;
  const fs = makeFlatState(state, 'ai');
  const phase: 'opening' | 'midgame' | 'endgame' =
    remaining > 700 ? 'opening' : remaining > 250 ? 'midgame' : 'endgame';

  // Voronoi and frontier for reasoning
  const [voronoiMy, voronoiOpp, voronoiContested] = voronoiEstimate(fs.grid, fs.myCells, fs.otherCells);
  const myFA = analyzeFrontier(fs.grid, fs.myCells, fs.otherCells);
  const oppFA = analyzeFrontier(fs.grid, fs.otherCells, fs.myCells);

  // ---- Strategy 1: Minimax (stronger in endgame) ----
  let minimaxDepth: number;
  if (remaining < 40) minimaxDepth = 6;
  else if (remaining < 100) minimaxDepth = 5;
  else if (remaining < 300) minimaxDepth = 4;
  else minimaxDepth = 3;

  const sorted = sortMovesFlat(fs, available);

  const minimaxScores: Map<number, number> = new Map();
  let bestMinimaxColor = sorted[0];
  let bestMinimaxScore = -Infinity;

  for (const color of sorted) {
    const next = flatMove(fs, color);
    // Combine minimax deep search with full evaluation of immediate position
    const mmScore = minimax(next, minimaxDepth - 1, -Infinity, Infinity, false);
    const fullScore = evaluateFull(next);
    const score = mmScore * 0.7 + fullScore * 0.3;
    minimaxScores.set(color, score);
    if (score > bestMinimaxScore) {
      bestMinimaxScore = score;
      bestMinimaxColor = color;
    }
  }

  // ---- Strategy 2: Greedy Beam Search (stronger in mid-game) ----
  const beamDepth = remaining < 100 ? 6 : 8;
  const beamWidth = 4;

  const beamScores: Map<number, number> = new Map();
  let bestBeamColor = sorted[0];
  let bestBeamScore = -Infinity;

  for (const color of sorted) {
    const next = flatMove(fs, color);
    const oppAvail = getAvailableFlat(next.otherColor, next.myColor);
    let worstAfterOpp = Infinity;
    for (const oc of oppAvail) {
      const afterOpp = flatMoveSwap(next, oc);
      const val = greedyBeamScore(afterOpp, beamWidth, beamDepth - 2);
      if (val < worstAfterOpp) worstAfterOpp = val;
    }
    beamScores.set(color, worstAfterOpp);
    if (worstAfterOpp > bestBeamScore) {
      bestBeamScore = worstAfterOpp;
      bestBeamColor = color;
    }
  }

  // ---- Strategy 3: Opponent Denial ----
  const oppFs = swapFlat(fs);
  const oppAvail = getAvailableFlat(oppFs.myColor, oppFs.otherColor);
  let oppBestColor = -1;
  let oppBestCaptures = 0;
  for (const c of oppAvail) {
    const cap = countCapturesFlat(oppFs.grid, oppFs.myCells, oppFs.otherCells, c);
    if (cap > oppBestCaptures) {
      oppBestCaptures = cap;
      oppBestColor = c;
    }
  }

  // Captures per color
  const capturesMap: Map<number, number> = new Map();
  for (const color of available) {
    capturesMap.set(color, countCapturesFlat(fs.grid, fs.myCells, fs.otherCells, color));
  }

  // ---- Combine strategies ----
  const strategiesAgree = bestMinimaxColor === bestBeamColor;

  const minimaxWeight = remaining < 150 ? 0.6 : 0.35;
  const beamWeight = 1 - minimaxWeight;

  const mmValues = sorted.map(c => minimaxScores.get(c) ?? -Infinity);
  const bmValues = sorted.map(c => beamScores.get(c) ?? -Infinity);
  const mmFinite = mmValues.filter(v => v > -Infinity);
  const bmFinite = bmValues.filter(v => v > -Infinity);

  const mmMin = mmFinite.length ? Math.min(...mmFinite) : 0;
  const mmMax = mmFinite.length ? Math.max(...mmFinite) : 0;
  const bmMin = bmFinite.length ? Math.min(...bmFinite) : 0;
  const bmMax = bmFinite.length ? Math.max(...bmFinite) : 0;

  const mmRange = mmMax - mmMin || 1;
  const bmRange = bmMax - bmMin || 1;

  let bestColor = sorted[0];
  let bestCombined = -Infinity;
  const combinedScores: Map<number, number> = new Map();

  for (const color of sorted) {
    const mmNorm = ((minimaxScores.get(color) ?? mmMin) - mmMin) / mmRange;
    const bmNorm = ((beamScores.get(color) ?? bmMin) - bmMin) / bmRange;

    let combined = mmNorm * minimaxWeight + bmNorm * beamWeight;

    if (color === oppBestColor && oppBestCaptures > 5) {
      combined += 0.15;
    }

    combinedScores.set(color, combined);

    if (combined > bestCombined) {
      bestCombined = combined;
      bestColor = color;
    }
  }

  if (strategiesAgree) {
    bestColor = bestMinimaxColor;
  }

  // Build candidates
  const candidates: MoveCandidate[] = sorted.map(color => ({
    color,
    captures: capturesMap.get(color) ?? 0,
    minimaxScore: minimaxScores.get(color) ?? 0,
    beamScore: beamScores.get(color) ?? 0,
    combinedScore: combinedScores.get(color) ?? 0,
    blocksOpponent: color === oppBestColor,
    blockedCells: color === oppBestColor ? oppBestCaptures : 0,
  }));

  // Sort candidates by combinedScore desc
  candidates.sort((a, b) => b.combinedScore - a.combinedScore);

  // Confidence
  let confidence: 'high' | 'medium' | 'low' = 'medium';
  if (strategiesAgree) confidence = 'high';
  else {
    const top = candidates[0]?.combinedScore ?? 0;
    const second = candidates[1]?.combinedScore ?? 0;
    if (top - second > 0.3) confidence = 'high';
    else if (top - second < 0.1) confidence = 'low';
  }

  const reasoning: AIReasoning = {
    chosenColor: bestColor,
    remaining,
    phase,
    minimaxDepth,
    beamDepth,
    candidates,
    bestMinimaxColor,
    bestBeamColor,
    strategiesAgree,
    oppBestColor,
    oppBestCaptures,
    chosenBlocksOpponent: bestColor === oppBestColor && oppBestCaptures > 0,
    myFrontierCount: myFA.frontierCount,
    oppFrontierCount: oppFA.frontierCount,
    voronoiMy,
    voronoiOpp,
    voronoiContested,
    capturedThisMove: capturesMap.get(bestColor) ?? 0,
    confidence,
  };

  return { color: bestColor, reasoning };
}

function emptyReasoning(color: number, state: GameState): AIReasoning {
  const remaining = TOTAL_CELLS - state.playerScore - state.aiScore;
  return {
    chosenColor: color,
    remaining,
    phase: remaining > 700 ? 'opening' : remaining > 250 ? 'midgame' : 'endgame',
    minimaxDepth: 0,
    beamDepth: 0,
    candidates: [],
    bestMinimaxColor: color,
    bestBeamColor: color,
    strategiesAgree: true,
    oppBestColor: -1,
    oppBestCaptures: 0,
    chosenBlocksOpponent: false,
    myFrontierCount: 0,
    oppFrontierCount: 0,
    voronoiMy: state.aiScore,
    voronoiOpp: state.playerScore,
    voronoiContested: 0,
    capturedThisMove: 0,
    confidence: 'high',
  };
}
