// Own formulas, taken over from Curves (github.com/bart4223/Curves2): a small safe expression parser.
// No eval, no Function: the text becomes a tree of closures. Letters other than x and e are factors.

export type Values = Record<string, number>;

export const MAX_FORMULA_LENGTH = 200;
const MAX_DEPTH = 40;
const MAX_FACTORS = 8;

export class FormulaError extends Error {
  /** 0-based position in the text the user typed. */
  readonly pos: number;
  constructor(message: string, pos: number) {
    super(message);
    this.pos = pos;
  }
}

type Fn = (...a: number[]) => number;
const FUNCTIONS: Record<string, { arity: number; run: Fn }> = {
  sin: { arity: 1, run: Math.sin },
  cos: { arity: 1, run: Math.cos },
  tan: { arity: 1, run: Math.tan },
  asin: { arity: 1, run: Math.asin },
  acos: { arity: 1, run: Math.acos },
  atan: { arity: 1, run: Math.atan },
  sinh: { arity: 1, run: Math.sinh },
  cosh: { arity: 1, run: Math.cosh },
  tanh: { arity: 1, run: Math.tanh },
  exp: { arity: 1, run: Math.exp },
  ln: { arity: 1, run: Math.log },
  log: { arity: 1, run: Math.log10 },
  sqrt: { arity: 1, run: Math.sqrt },
  abs: { arity: 1, run: Math.abs },
  floor: { arity: 1, run: Math.floor },
  ceil: { arity: 1, run: Math.ceil },
  sign: { arity: 1, run: Math.sign },
  min: { arity: 2, run: Math.min },
  max: { arity: 2, run: Math.max },
  pow: { arity: 2, run: Math.pow },
  atan2: { arity: 2, run: Math.atan2 },
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };
// longest names first so "atan2" wins over "atan" and "sinh" over "sin"
const NAMES = [...Object.keys(FUNCTIONS), ...Object.keys(CONSTANTS)].sort((a, b) => b.length - a.length);

interface Token {
  kind: "num" | "var" | "const" | "fn" | "op" | "(" | ")" | ",";
  text: string;
  pos: number;
  value?: number;
}

function tokenize(src: string, offset: number): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    const pos = i + offset;
    if (/\s/.test(ch)) {
      i++;
    } else if (/[0-9.]/.test(ch)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new FormulaError(`"${ch}" is not a number`, pos);
      out.push({ kind: "num", text: m[0], pos, value: Number(m[0]) });
      i += m[0].length;
    } else if (/[a-zA-Z]/.test(ch)) {
      const rest = src.slice(i).toLowerCase();
      const name = NAMES.find((n) => rest.startsWith(n));
      if (name) {
        out.push({ kind: name in FUNCTIONS ? "fn" : "const", text: name, pos });
        i += name.length;
      } else {
        out.push({ kind: "var", text: ch.toLowerCase(), pos });
        i++;
      }
    } else if ("+-*/^".includes(ch)) {
      out.push({ kind: "op", text: ch, pos });
      i++;
    } else if (ch === "(" || ch === ")" || ch === ",") {
      out.push({ kind: ch, text: ch, pos });
      i++;
    } else {
      throw new FormulaError(`unexpected character "${ch}"`, pos);
    }
  }
  return out;
}

type Node = (v: Values) => number;

class Parser {
  private i = 0;
  private depth = 0;
  readonly vars = new Set<string>();
  private readonly t: Token[];
  private readonly end: number;

  constructor(tokens: Token[], endPos: number) {
    this.t = tokens;
    this.end = endPos;
  }

  private peek(): Token | undefined {
    return this.t[this.i];
  }

  private fail(msg: string, tok?: Token): never {
    throw new FormulaError(msg, tok ? tok.pos : this.end);
  }

  parse(): Node {
    if (this.t.length === 0) this.fail("the formula is empty");
    const n = this.expr();
    const rest = this.peek();
    if (rest) this.fail(rest.kind === ")" ? "there is no ( for this )" : `unexpected "${rest.text}"`, rest);
    return n;
  }

  private enter(): void {
    if (++this.depth > MAX_DEPTH) this.fail("the formula is nested too deeply", this.peek());
  }

  private expr(): Node {
    this.enter();
    let left = this.term();
    for (;;) {
      const p = this.peek();
      if (p && p.kind === "op" && (p.text === "+" || p.text === "-")) {
        this.i++;
        const l = left;
        const r = this.term();
        left = p.text === "+" ? (v) => l(v) + r(v) : (v) => l(v) - r(v);
      } else break;
    }
    this.depth--;
    return left;
  }

  private startsOperand(t: Token | undefined): boolean {
    return !!t && (t.kind === "num" || t.kind === "var" || t.kind === "const" || t.kind === "fn" || t.kind === "(");
  }

  private term(): Node {
    let left = this.unary();
    for (;;) {
      const p = this.peek();
      if (p && p.kind === "op" && (p.text === "*" || p.text === "/")) {
        this.i++;
        const l = left;
        const r = this.unary();
        if (p.text === "/") {
          left = (v) => l(v) / r(v);
        } else left = (v) => l(v) * r(v);
      } else if (this.startsOperand(p)) {
        // implicit multiplication: 2x, 3(x+1), a sin(x)
        const l = left;
        const r = this.unary();
        left = (v) => l(v) * r(v);
      } else break;
    }
    return left;
  }

  private unary(): Node {
    const p = this.peek();
    if (p && p.kind === "op" && (p.text === "-" || p.text === "+")) {
      this.i++;
      this.enter();
      const n = this.unary();
      this.depth--;
      return p.text === "-" ? (v) => -n(v) : n;
    }
    return this.power();
  }

  private power(): Node {
    const base = this.atom();
    const p = this.peek();
    if (p && p.kind === "op" && p.text === "^") {
      this.i++;
      this.enter();
      const exp = this.unary(); // right associative, and 2^-1 works
      this.depth--;
      return (v) => Math.pow(base(v), exp(v));
    }
    return base;
  }

  private atom(): Node {
    const t = this.peek();
    if (!t) return this.fail("the formula ends too early");
    this.i++;
    if (t.kind === "num") return () => t.value as number;
    if (t.kind === "const") {
      const c = CONSTANTS[t.text];
      return () => c;
    }
    if (t.kind === "var") {
      if (t.text === "y") this.fail("y is the result; write the formula in x and letters like a, b, c", t);
      this.vars.add(t.text);
      const name = t.text;
      return (v) => v[name];
    }
    if (t.kind === "(") {
      this.enter();
      const n = this.expr();
      this.depth--;
      const close = this.peek();
      if (!close || close.kind !== ")") this.fail("( is not closed", t);
      this.i++;
      return n;
    }
    if (t.kind === "fn") {
      const f = FUNCTIONS[t.text];
      const open = this.peek();
      if (!open || open.kind !== "(") this.fail(`${t.text} needs ( after it`, t);
      this.i++;
      const args: Node[] = [];
      this.enter();
      args.push(this.expr());
      while (this.peek()?.kind === ",") {
        this.i++;
        args.push(this.expr());
      }
      this.depth--;
      const close = this.peek();
      if (!close || close.kind !== ")") this.fail(`( of ${t.text} is not closed`, open);
      this.i++;
      if (args.length !== f.arity) this.fail(`${t.text} takes ${f.arity} value${f.arity > 1 ? "s" : ""}, not ${args.length}`, t);
      const run = f.run;
      return args.length === 1 ? (v) => run(args[0](v)) : (v) => run(args[0](v), args[1](v));
    }
    return this.fail(`unexpected "${t.text}"`, t);
  }
}

export type Formula = { run(values: Values): number; factors: string[] };

/** "y=a*sin(x)" or "a*sin(x)". Throws a FormulaError that says where it went wrong. */
export function compileFormula(text: string): Formula {
  if (text.length > MAX_FORMULA_LENGTH) throw new FormulaError(`the formula is longer than ${MAX_FORMULA_LENGTH} characters`, MAX_FORMULA_LENGTH);
  const offset = /^\s*y\s*=\s*/i.exec(text)?.[0].length ?? 0;
  const parser = new Parser(tokenize(text.slice(offset), offset), text.length);
  const run = parser.parse();
  return { run, factors: [...parser.vars].filter((n) => n !== "x").sort() };
}
