import { useState, useEffect, useCallback, useRef, useMemo, type ReactNode } from 'react';
import {
  createInitialState,
  makeMove,
  getAvailableColors,
  getAIMove,
  checkStalemate,
  getNeighbors,
  GameState,
  AIReasoning,
  ROWS,
  COLS,
  TOTAL_CELLS,
  COLORS,
  COLORS_DARK,
  COLOR_NAMES,
  NUM_COLORS,
} from './game';

// ==================== HEX GRID CONSTANTS ====================

const S = 9;
const SQRT3 = Math.sqrt(3);
const HEX_W = S * SQRT3;
const PAD = 3;

function hexCenter(r: number, c: number): [number, number] {
  const x = PAD + HEX_W / 2 + c * HEX_W + (r % 2 ? HEX_W / 2 : 0);
  const y = PAD + S + r * S * 1.5;
  return [x, y];
}

const RS = S - 0.5;

function hexPointsStr(cx: number, cy: number, size: number = RS): string {
  return [0, 1, 2, 3, 4, 5]
    .map((i) => {
      const angle = ((60 * i - 90) * Math.PI) / 180;
      return `${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`;
    })
    .join(' ');
}

const lastEvenX = PAD + HEX_W / 2 + (COLS - 1) * HEX_W;
const lastOddX = PAD + HEX_W / 2 + (COLS - 1) * HEX_W + HEX_W / 2;
const maxCX = Math.max(lastEvenX, lastOddX);
const maxCY = PAD + S + (ROWS - 1) * S * 1.5;
const SVG_W = maxCX + HEX_W / 2 + PAD;
const SVG_H = maxCY + S + PAD;

// ==================== COMPONENTS ====================

function HexBoard({
  state,
  lastMove,
}: {
  state: GameState;
  lastMove: { who: 'player' | 'ai'; cells: Set<string> } | null;
}) {
  const hexes = useMemo(() => {
    const result: ReactNode[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const [cx, cy] = hexCenter(r, c);
        const colorIdx = state.grid[r][c];
        const isPlayer = state.playerCells[r][c];
        const isAI = state.aiCells[r][c];
        const key = `${r}-${c}`;
        const isNew = lastMove?.cells.has(key);

        let strokeColor = 'rgba(0,0,0,0.1)';
        let strokeWidth = 0.3;

        if (isPlayer) {
          strokeColor = 'rgba(255,255,255,0.75)';
          strokeWidth = 0.9;
        } else if (isAI) {
          strokeColor = 'rgba(0,0,0,0.6)';
          strokeWidth = 0.9;
        }

        result.push(
          <polygon
            key={key}
            points={hexPointsStr(cx, cy)}
            fill={COLORS[colorIdx]}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
            className={isNew ? 'hex-new' : ''}
            style={{
              filter: isPlayer
                ? 'brightness(1.1)'
                : isAI
                  ? 'brightness(0.85) saturate(0.9)'
                  : 'none',
            }}
          />
        );

        if (isPlayer && r === ROWS - 1 && c === 0) {
          result.push(
            <text key="p-marker" x={cx} y={cy + 0.5} textAnchor="middle" dominantBaseline="central" fontSize="6" className="select-none">👤</text>
          );
        }
        if (isAI && r === 0 && c === COLS - 1) {
          result.push(
            <text key="ai-marker" x={cx} y={cy + 0.5} textAnchor="middle" dominantBaseline="central" fontSize="6" className="select-none">🤖</text>
          );
        }
      }
    }
    return result;
  }, [state, lastMove]);

  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${SVG_H}`}
      className="w-full mx-auto"
      style={{ filter: 'drop-shadow(0 4px 24px rgba(0,0,0,0.3))' }}
    >
      <rect x="0" y="0" width={SVG_W} height={SVG_H} rx="12" fill="rgba(15,23,42,0.6)" />
      {hexes}
    </svg>
  );
}

function ScoreBar({ state }: { state: GameState }) {
  const playerPct = (state.playerScore / TOTAL_CELLS) * 100;
  const aiPct = (state.aiScore / TOTAL_CELLS) * 100;
  const freePct = 100 - playerPct - aiPct;

  return (
    <div className="flex flex-col items-center h-full py-2 gap-2 w-14 shrink-0">
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-base leading-none">🤖</span>
        <span className="text-[10px] text-slate-400 font-medium">ИИ</span>
        <span className="bg-white/10 px-1.5 py-0.5 rounded-full text-rose-300 font-bold text-[11px] tabular-nums">{state.aiScore}</span>
        <span className="text-[10px] text-slate-500 tabular-nums">{aiPct.toFixed(0)}%</span>
      </div>
      <div className="flex-1 w-3 bg-slate-700/50 rounded-full overflow-hidden flex flex-col min-h-0">
        <div className="w-full bg-gradient-to-b from-rose-400 to-rose-500 transition-all duration-500 ease-out shrink-0" style={{ height: `${aiPct}%` }} />
        <div className="w-full bg-slate-600/20 transition-all duration-500 ease-out shrink-0" style={{ height: `${freePct}%` }} />
        <div className="w-full bg-gradient-to-b from-emerald-500 to-emerald-400 transition-all duration-500 ease-out shrink-0" style={{ height: `${playerPct}%` }} />
      </div>
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-[10px] text-slate-500 tabular-nums">{playerPct.toFixed(0)}%</span>
        <span className="bg-white/10 px-1.5 py-0.5 rounded-full text-emerald-300 font-bold text-[11px] tabular-nums">{state.playerScore}</span>
        <span className="text-[10px] text-slate-400 font-medium">Вы</span>
        <span className="text-base leading-none">👤</span>
      </div>
    </div>
  );
}

function ColorPicker({
  state,
  onPick,
  disabled,
}: {
  state: GameState;
  onPick: (color: number) => void;
  disabled: boolean;
}) {
  const available = getAvailableColors(state);

  const captures = useMemo(() => {
    const result: number[] = [];
    for (let i = 0; i < NUM_COLORS; i++) {
      if (!available.includes(i)) { result.push(0); continue; }
      let count = 0;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (state.playerCells[r][c] || state.aiCells[r][c]) continue;
          if (state.grid[r][c] !== i) continue;
          const neighbors = getNeighbors(r, c);
          for (let j = 0; j < neighbors.length; j++) {
            const [nr, nc] = neighbors[j];
            if (state.playerCells[nr][nc]) { count++; break; }
          }
        }
      }
      result.push(count);
    }
    return result;
  }, [state, available]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-sm text-slate-400 h-5">
        {disabled ? (
          <span className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            ИИ думает...
          </span>
        ) : state.gameOver ? '' : 'Выберите цвет:'}
      </div>
      <div className="flex gap-3 flex-wrap justify-center">
        {Array.from({ length: NUM_COLORS }, (_, i) => {
          const isAvailable = available.includes(i);
          const isForbidden = !isAvailable;
          const isPlayerColor = i === state.playerColor;
          const isAiColor = i === state.aiColor;

          return (
            <button
              key={i}
              onClick={() => !disabled && isAvailable && onPick(i)}
              disabled={disabled || isForbidden}
              className={`
                relative w-14 h-14 rounded-2xl transition-all duration-200
                ${isAvailable && !disabled ? 'hover:scale-110 hover:shadow-lg cursor-pointer active:scale-95' : 'opacity-25 cursor-not-allowed scale-90'}
                ${isPlayerColor ? 'ring-2 ring-white/50 ring-offset-2 ring-offset-slate-900' : ''}
                ${isAiColor ? 'ring-2 ring-red-500/50 ring-offset-2 ring-offset-slate-900' : ''}
              `}
              style={{
                background: `linear-gradient(135deg, ${COLORS[i]}, ${COLORS_DARK[i]})`,
                boxShadow: isAvailable && !disabled ? `0 4px 14px ${COLORS[i]}44` : 'none',
              }}
              title={`${isPlayerColor ? '(Ваш цвет) ' : ''}${isAiColor ? '(Цвет ИИ) ' : ''}+${captures[i]} клеток`}
            >
              {isAvailable && !disabled && captures[i] > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-white text-slate-900 text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center shadow">
                  +{captures[i]}
                </span>
              )}
              {isPlayerColor && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[9px]">👤</span>}
              {isAiColor && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[9px]">🤖</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GameOverOverlay({ state, onNewGame }: { state: GameState; onNewGame: () => void }) {
  if (!state.gameOver) return null;

  const emoji = state.winner === 'player' ? '🎉' : state.winner === 'ai' ? '🤖' : '🤝';
  const title = state.winner === 'player' ? 'Вы победили!' : state.winner === 'ai' ? 'ИИ победил!' : 'Ничья!';
  const subtitle = state.winner === 'player' ? 'Отличная стратегия!' : state.winner === 'ai' ? 'Попробуйте ещё раз!' : 'Достойная партия!';

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-800 border border-slate-700 rounded-3xl p-8 max-w-sm w-full text-center space-y-5 shadow-2xl">
        <div className="text-6xl">{emoji}</div>
        <div>
          <h2 className="text-2xl font-bold text-white">{title}</h2>
          <p className="text-slate-400 mt-1">{subtitle}</p>
        </div>
        <div className="flex justify-center gap-8 text-lg">
          <div>
            <div className="text-emerald-400 font-bold text-2xl">{state.playerScore}</div>
            <div className="text-slate-500 text-xs">Вы</div>
          </div>
          <div className="w-px bg-slate-700" />
          <div>
            <div className="text-rose-400 font-bold text-2xl">{state.aiScore}</div>
            <div className="text-slate-500 text-xs">ИИ</div>
          </div>
        </div>
        <button
          onClick={onNewGame}
          className="w-full py-3 px-6 bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-violet-500 hover:to-indigo-500 transition-all hover:shadow-lg hover:shadow-indigo-500/25 active:scale-95 cursor-pointer"
        >
          Новая игра
        </button>
      </div>
    </div>
  );
}

// ==================== AI REASONING PANEL ====================

function ColorDot({ colorIdx, size = 14 }: { colorIdx: number; size?: number }) {
  if (colorIdx < 0 || colorIdx >= NUM_COLORS) return null;
  return (
    <span
      className="inline-block rounded-full shrink-0"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${COLORS[colorIdx]}, ${COLORS_DARK[colorIdx]})`,
        boxShadow: `0 0 6px ${COLORS[colorIdx]}55`,
      }}
    />
  );
}

function phaseLabel(phase: string): string {
  if (phase === 'opening') return '🌅 Дебют';
  if (phase === 'midgame') return '⚔️ Миттельшпиль';
  return '🏁 Эндшпиль';
}

function confidenceLabel(c: string): { text: string; cls: string } {
  if (c === 'high') return { text: 'Высокая', cls: 'text-emerald-400' };
  if (c === 'medium') return { text: 'Средняя', cls: 'text-amber-400' };
  return { text: 'Низкая', cls: 'text-rose-400' };
}

function buildExplanation(r: AIReasoning): string[] {
  const lines: string[] = [];
  const colorName = COLOR_NAMES[r.chosenColor];

  // Main decision
  lines.push(`Выбираю ${colorName.toLowerCase()} цвет.`);

  // Captures
  if (r.capturedThisMove > 0) {
    lines.push(`Этим ходом захватываю ${r.capturedThisMove} ${cellWord(r.capturedThisMove)}.`);
  } else {
    lines.push(`Этот ход не даёт захвата сейчас, но улучшает позицию на будущее.`);
  }

  // Why this color
  if (r.strategiesAgree) {
    lines.push(`Оба метода анализа (просчёт вариантов и стратегический поиск) единогласно рекомендуют этот ход.`);
  } else {
    const mmName = COLOR_NAMES[r.bestMinimaxColor];
    const bmName = COLOR_NAMES[r.bestBeamColor];
    lines.push(`Просчёт вариантов предлагал ${mmName.toLowerCase()}, а стратегический поиск — ${bmName.toLowerCase()}.`);
    if (r.phase === 'endgame') {
      lines.push(`В эндшпиле больше доверяю точному просчёту.`);
    } else {
      lines.push(`В ${r.phase === 'opening' ? 'начале игры' : 'середине игры'} важнее долгосрочная стратегия.`);
    }
  }

  // Blocking
  if (r.chosenBlocksOpponent && r.oppBestCaptures > 3) {
    lines.push(`Бонус: этот ход блокирует противнику захват ${r.oppBestCaptures} ${cellWord(r.oppBestCaptures)}!`);
  } else if (r.oppBestColor >= 0 && r.oppBestCaptures > 5) {
    lines.push(`Замечаю, что ${COLOR_NAMES[r.oppBestColor].toLowerCase()} дал бы противнику ${r.oppBestCaptures} ${cellWord(r.oppBestCaptures)}, но сейчас важнее своя стратегия.`);
  }

  // Territory outlook
  if (r.voronoiMy > r.voronoiOpp + 30) {
    lines.push(`Моя проекция территории: ${r.voronoiMy} vs ${r.voronoiOpp} у противника. Преимущество!`);
  } else if (r.voronoiOpp > r.voronoiMy + 30) {
    lines.push(`Противник опережает по проекции: ${r.voronoiOpp} vs ${r.voronoiMy}. Нужно догонять.`);
  } else {
    lines.push(`Проекция территории примерно равна: ${r.voronoiMy} vs ${r.voronoiOpp}. Игра сбалансирована.`);
  }

  if (r.voronoiContested > 20) {
    lines.push(`${r.voronoiContested} спорных ${cellWord(r.voronoiContested)} — борьба за них решит исход.`);
  }

  // Frontier
  if (r.myFrontierCount > r.oppFrontierCount + 10) {
    lines.push(`Моя граница шире (${r.myFrontierCount} vs ${r.oppFrontierCount}), больше возможностей для захвата.`);
  } else if (r.oppFrontierCount > r.myFrontierCount + 10) {
    lines.push(`У противника шире граница (${r.oppFrontierCount} vs ${r.myFrontierCount}), нужно расширяться.`);
  }

  return lines;
}

function cellWord(n: number): string {
  const mod = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 19) return 'клеток';
  if (mod === 1) return 'клетку';
  if (mod >= 2 && mod <= 4) return 'клетки';
  return 'клеток';
}

function AIReasoningPanel({
  reasoning,
  aiThinking,
  visible,
  onToggle,
}: {
  reasoning: AIReasoning | null;
  aiThinking: boolean;
  visible: boolean;
  onToggle: () => void;
}) {
  const [pos, setPos] = useState({ x: -1, y: -1 });
  const [minimized, setMinimized] = useState(false);
  const dragging = useRef(false);
  const offset = useRef({ x: 0, y: 0 });
  const panelRef = useRef<HTMLDivElement>(null);

  // Initialize position to top-right on first show
  useEffect(() => {
    if (visible && pos.x === -1) {
      setPos({ x: window.innerWidth - 270, y: 12 });
    }
  }, [visible, pos.x]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    dragging.current = true;
    offset.current = {
      x: e.clientX - pos.x,
      y: e.clientY - pos.y,
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [pos]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging.current) return;
    const newX = e.clientX - offset.current.x;
    const newY = e.clientY - offset.current.y;
    setPos({
      x: Math.max(0, Math.min(window.innerWidth - 60, newX)),
      y: Math.max(0, Math.min(window.innerHeight - 40, newY)),
    });
  }, []);

  const onPointerUp = useCallback(() => {
    dragging.current = false;
  }, []);

  if (!visible) {
    return (
      <button
        onClick={onToggle}
        className="fixed bottom-4 right-4 z-50 flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-700/90 transition-colors cursor-pointer shadow-lg backdrop-blur-sm"
      >
        <span>🧠</span>
        <span>Мысли ИИ</span>
      </button>
    );
  }

  return (
    <div
      ref={panelRef}
      className="fixed z-50 select-none"
      style={{
        left: pos.x,
        top: pos.y,
        width: minimized ? 'auto' : 248,
      }}
    >
      {/* Title bar — draggable */}
      <div
        className="flex items-center justify-between gap-2 bg-slate-800 border border-slate-700 rounded-t-xl px-3 py-1.5 cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-sm">🧠</span>
          <span className="text-xs font-semibold text-slate-300">Мысли ИИ</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setMinimized(v => !v)}
            className="w-5 h-5 flex items-center justify-center rounded hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer text-xs"
            title={minimized ? 'Развернуть' : 'Свернуть'}
          >
            {minimized ? '▢' : '—'}
          </button>
          <button
            onClick={onToggle}
            className="w-5 h-5 flex items-center justify-center rounded hover:bg-rose-600/60 text-slate-400 hover:text-white transition-colors cursor-pointer text-xs"
            title="Закрыть"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Content */}
      {!minimized && (
        <div
          className="bg-slate-800/95 border border-t-0 border-slate-700 rounded-b-xl p-3 overflow-y-auto space-y-2.5 backdrop-blur-sm reasoning-scroll"
          style={{ maxHeight: 'min(500px, calc(100vh - 120px))' }}
        >
          {aiThinking ? (
            <div className="flex flex-col items-center gap-3 py-6">
              <div className="flex gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
              <span className="text-xs text-slate-400">Анализирую позицию...</span>
            </div>
          ) : reasoning ? (
            <>
              {/* Phase & confidence */}
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">{phaseLabel(reasoning.phase)}</span>
                <span className={`${confidenceLabel(reasoning.confidence).cls} font-medium`}>
                  {confidenceLabel(reasoning.confidence).text}
                </span>
              </div>

              {/* Chosen color */}
              <div className="flex items-center gap-2 bg-slate-700/40 rounded-xl p-2">
                <ColorDot colorIdx={reasoning.chosenColor} size={18} />
                <div>
                  <div className="text-[11px] font-semibold text-white">
                    {COLOR_NAMES[reasoning.chosenColor]}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    +{reasoning.capturedThisMove} {cellWord(reasoning.capturedThisMove)}
                  </div>
                </div>
              </div>

              {/* Explanation paragraphs */}
              <div className="space-y-1.5">
                {buildExplanation(reasoning).map((line, i) => (
                  <p key={i} className="text-[11px] text-slate-300 leading-relaxed">
                    {line}
                  </p>
                ))}
              </div>

              {/* Candidates comparison */}
              {reasoning.candidates.length > 1 && (
                <div className="pt-2 border-t border-slate-700/40">
                  <div className="text-[10px] text-slate-500 mb-1.5 font-medium uppercase tracking-wider">
                    Варианты
                  </div>
                  <div className="space-y-1">
                    {reasoning.candidates.map((cand, i) => {
                      const isChosen = cand.color === reasoning.chosenColor;
                      const barWidth = reasoning.candidates[0].combinedScore > 0
                        ? Math.max(5, (cand.combinedScore / reasoning.candidates[0].combinedScore) * 100)
                        : 50;
                      return (
                        <div key={cand.color} className={`flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 ${isChosen ? 'bg-slate-700/50' : ''}`}>
                          <span className="text-[10px] text-slate-500 w-3 tabular-nums">{i + 1}.</span>
                          <ColorDot colorIdx={cand.color} size={9} />
                          <div className="flex-1 min-w-0">
                            <div className="h-1.5 bg-slate-700/60 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${isChosen ? 'bg-emerald-400' : 'bg-slate-500'}`}
                                style={{ width: `${barWidth}%` }}
                              />
                            </div>
                          </div>
                          <span className="text-[10px] text-slate-400 tabular-nums w-6 text-right">+{cand.captures}</span>
                          {cand.blocksOpponent && cand.blockedCells > 2 && <span className="text-[9px]">🛡</span>}
                          {isChosen && <span className="text-[9px]">✓</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Analysis stats */}
              <div className="pt-2 border-t border-slate-700/40 grid grid-cols-2 gap-x-2 gap-y-0.5">
                <div className="text-[10px] text-slate-500">Просчёт</div>
                <div className="text-[10px] text-slate-300 text-right">{reasoning.minimaxDepth} ходов</div>
                <div className="text-[10px] text-slate-500">Луч. поиск</div>
                <div className="text-[10px] text-slate-300 text-right">{reasoning.beamDepth} ходов</div>
                <div className="text-[10px] text-slate-500">Моя граница</div>
                <div className="text-[10px] text-slate-300 text-right">{reasoning.myFrontierCount}</div>
                <div className="text-[10px] text-slate-500">Гр. соперника</div>
                <div className="text-[10px] text-slate-300 text-right">{reasoning.oppFrontierCount}</div>
                <div className="text-[10px] text-slate-500">Осталось</div>
                <div className="text-[10px] text-slate-300 text-right">{reasoning.remaining}</div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500 py-4 text-center">
              Сделайте первый ход, чтобы увидеть анализ ИИ.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ==================== MAIN APP ====================

export default function App() {
  const [state, setState] = useState<GameState>(() => createInitialState());
  const [aiThinking, setAiThinking] = useState(false);
  const [lastMove, setLastMove] = useState<{ who: 'player' | 'ai'; cells: Set<string> } | null>(null);
  const [moveHistory, setMoveHistory] = useState<number[]>([]);
  const [aiReasoning, setAiReasoning] = useState<AIReasoning | null>(null);
  const [showReasoning, setShowReasoning] = useState(true);

  // AI turn
  useEffect(() => {
    if (state.currentTurn === 'ai' && !state.gameOver) {
      setAiThinking(true);
      const timer = setTimeout(() => {
        const { color: move, reasoning } = getAIMove(state);
        setAiReasoning(reasoning);

        const newState = makeMove(state, 'ai', move);

        const newCells = new Set<string>();
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (newState.aiCells[r][c] && !state.aiCells[r][c]) {
              newCells.add(`${r}-${c}`);
            }
          }
        }

        setLastMove({ who: 'ai', cells: newCells });
        setMoveHistory((prev) => [...prev, move]);

        if (!newState.gameOver && checkStalemate(newState)) {
          setState({
            ...newState,
            gameOver: true,
            winner: newState.playerScore > newState.aiScore ? 'player' : newState.aiScore > newState.playerScore ? 'ai' : 'draw',
          });
        } else {
          setState(newState);
        }

        setAiThinking(false);
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [state]);

  const handleColorChoice = useCallback(
    (color: number) => {
      if (state.currentTurn !== 'player' || state.gameOver || aiThinking) return;
      // Validate: can't pick own or opponent's current color
      if (color === state.playerColor || color === state.aiColor) return;

      const newState = makeMove(state, 'player', color);

      const newCells = new Set<string>();
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (newState.playerCells[r][c] && !state.playerCells[r][c]) {
            newCells.add(`${r}-${c}`);
          }
        }
      }

      setLastMove({ who: 'player', cells: newCells });
      setMoveHistory((prev) => [...prev, color]);

      if (!newState.gameOver && checkStalemate(newState)) {
        setState({
          ...newState,
          gameOver: true,
          winner: newState.playerScore > newState.aiScore ? 'player' : newState.aiScore > newState.playerScore ? 'ai' : 'draw',
        });
      } else {
        setState(newState);
      }
    },
    [state, aiThinking]
  );

  const handleNewGame = useCallback(() => {
    setState(createInitialState());
    setAiThinking(false);
    setLastMove(null);
    setMoveHistory([]);
    setAiReasoning(null);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex flex-col items-center p-3 sm:p-4 gap-3">
      <style>{`
        @keyframes hexPop {
          0% { transform: scale(0.7); opacity: 0.5; }
          50% { transform: scale(1.08); }
          100% { transform: scale(1); opacity: 1; }
        }
        .hex-new {
          animation: hexPop 0.4s ease-out;
        }
        .reasoning-scroll::-webkit-scrollbar { width: 4px; }
        .reasoning-scroll::-webkit-scrollbar-track { background: transparent; }
        .reasoning-scroll::-webkit-scrollbar-thumb { background: rgba(100,116,139,0.3); border-radius: 4px; }
      `}</style>

      {/* Header */}
      <div className="text-center space-y-0.5">
        <h1 className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-violet-400 via-pink-400 to-amber-400 tracking-tight">
          🎮 ФИЛЛЕР
        </h1>
        <p className="text-slate-500 text-xs">
          Захватите больше клеток, чем ИИ • Ход #{moveHistory.length + 1}
        </p>
      </div>

      {/* Board + ScoreBar */}
      <div className="flex items-stretch gap-2 w-full max-w-[750px]">
        <div className="flex-1 min-w-0">
          <HexBoard state={state} lastMove={lastMove} />
        </div>
        <ScoreBar state={state} />
      </div>

      {/* Floating AI Reasoning Panel */}
      <AIReasoningPanel
        reasoning={aiReasoning}
        aiThinking={aiThinking}
        visible={showReasoning}
        onToggle={() => setShowReasoning(v => !v)}
      />

      {/* Color Picker */}
      <ColorPicker
        state={state}
        onPick={handleColorChoice}
        disabled={aiThinking || state.gameOver || state.currentTurn !== 'player'}
      />

      {/* New Game Button */}
      <button
        onClick={handleNewGame}
        className="px-5 py-2 text-sm text-slate-400 border border-slate-700 rounded-xl hover:bg-slate-700/50 hover:text-white transition-all active:scale-95 cursor-pointer"
      >
        ↻ Новая игра
      </button>

      {/* Rules hint */}
      <div className="text-center text-slate-600 text-[11px] max-w-md leading-relaxed">
        <p>
          Выбирайте цвет, чтобы перекрасить свою территорию и захватить
          соседние клетки этого цвета. Нельзя выбирать свой текущий цвет и цвет противника.
        </p>
      </div>

      <GameOverOverlay state={state} onNewGame={handleNewGame} />
    </div>
  );
}
