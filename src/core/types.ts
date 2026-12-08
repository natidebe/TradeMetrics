export type Direction = "long" | "short";
export type Outcome = "win" | "loss" | "breakeven";
export type Mode = "additive" | "compounded";
export type Grain = "day" | "week" | "month";
export type Dimension =
  | "session"
  | "setup"
  | "emotion"
  | "symbol"
  | "direction"
  | "weekday"
  | "plan"
  | "tag";

/** One trade as the engine sees it. `pct` is percent of account: 0.6 means +0.6%. */
export type Trade = {
  id: string;
  date: string; // YYYY-MM-DD
  time: string | null;
  created: string;
  symbol: string;
  direction: Direction;
  pct: number;
  session: string | null;
  setup: string | null;
  emotion: string | null;
  plan: boolean | null;
  tags: string[];
};

export type Kpis = {
  trades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number | null; // fraction, 0.5 = 50%
  dayWinRate: number | null;
  expectancy: number | null;
  profitFactor: number | null;
  net: number;
  avgWin: number | null;
  avgLoss: number | null;
  payoff: number | null;
  best: number | null;
  worst: number | null;
  maxWinStreak: number;
  maxLossStreak: number;
  daysTraded: number;
  maxDrawdown: number;
  bestSession: string | null;
};

export type EquityPoint = {
  n: number;
  date: string;
  symbol: string;
  pct: number;
  cum: number;
  peak: number;
  drawdown: number;
};

export type PeriodTotal = {
  start: string;
  trades: number;
  wins: number;
  net: number;
};

export type CalendarDay = {
  date: string;
  inMonth: boolean;
  trades: number;
  net: number;
};

export type CalendarWeek = {
  start: string;
  days: CalendarDay[];
  trades: number;
  net: number;
};

export type BreakdownRow = {
  /** Raw value used to filter the trades list; null means not set. */
  key: string | null;
  label: string;
  trades: number;
  wins: number;
  winRate: number;
  net: number;
  avg: number;
  grossWin: number;
  grossLoss: number;
  profitFactor: number | null;
  best: number;
  worst: number;
};

/** One row of the process versus outcome table: plan rating against result. */
export type ProcessRow = {
  plan: "yes" | "no" | "unrated";
  trades: number;
  wins: number;
  losses: number;
  breakevens: number;
  net: number;
};
