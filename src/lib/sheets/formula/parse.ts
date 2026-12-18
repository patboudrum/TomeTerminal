/**
 * The formulas of a sheet (ADR-049): a small arithmetic language, read by hand and never run as
 * code. Numbers, the names of variables, `+ - * / %`, comparisons, parentheses and a few
 * functions. Nothing here can reach anything but the numbers it is given.
 */

export const FORMULA_LIMITS = {
  /** Characters of a formula. */
  length: 500,
  /** Nesting of parentheses, calls and signs. */
  depth: 32,
  /** Numbers, names, operators and calls of one formula. */
  nodes: 200,
  /** Largest magnitude of a number, typed or computed. */
  number: 1e12
} as const;

export type FormulaErrorCode =
  | 'empty'
  | 'tooLong'
  /** A character the language does not have. */
  | 'character'
  /** A token where another was expected, or the formula ends too soon. */
  | 'unexpected'
  | 'unclosed'
  | 'unknownFunction'
  | 'arity'
  | 'tooComplex'
  /** A number too large to be kept. */
  | 'number';

export interface FormulaProblem {
  readonly code: FormulaErrorCode;
  /** Index in the formula of what was rejected. */
  readonly at: number;
}

export type Node =
  | { readonly type: 'number'; readonly value: number }
  | { readonly type: 'variable'; readonly name: string }
  | { readonly type: 'negate'; readonly operand: Node }
  | { readonly type: 'binary'; readonly op: BinaryOp; readonly left: Node; readonly right: Node }
  | { readonly type: 'call'; readonly fn: FunctionName; readonly args: readonly Node[] };

export type BinaryOp = '+' | '-' | '*' | '/' | '%' | '<' | '<=' | '>' | '>=' | '==' | '!=';

/** How many arguments each function takes: `[least, most]`. */
export const FUNCTIONS = {
  abs: [1, 1],
  ceil: [1, 1],
  floor: [1, 1],
  trunc: [1, 1],
  round: [1, 2],
  min: [1, 50],
  max: [1, 50],
  clamp: [3, 3],
  if: [3, 3]
} as const satisfies Record<string, readonly [number, number]>;

export type FunctionName = keyof typeof FUNCTIONS;

const isFunction = (name: string): name is FunctionName => Object.hasOwn(FUNCTIONS, name);

export type Parsed =
  | { readonly ok: true; readonly ast: Node }
  | { readonly ok: false; readonly problem: FormulaProblem };

interface Token {
  readonly kind: 'number' | 'name' | 'symbol';
  readonly text: string;
  readonly at: number;
  readonly end: number;
}

class Rejected extends Error {
  constructor(readonly problem: FormulaProblem) {
    super(problem.code);
  }
}

const reject = (code: FormulaErrorCode, at: number): never => {
  throw new Rejected({ code, at });
};

const TOKEN =
  /(?<space>[\s\u00a0]+)|(?<number>\d+(?:\.\d+)?|\.\d+)|(?<name>[a-z][a-z0-9_]*)|(?<symbol><=|>=|==|!=|[-+*/%<>(),])/y;

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length) {
    const at = TOKEN.lastIndex;
    const match = TOKEN.exec(source);
    if (!match?.groups) return reject('character', at);
    const { space, number, name, symbol } = match.groups;
    if (space !== undefined) continue;
    const kind = number !== undefined ? 'number' : name !== undefined ? 'name' : 'symbol';
    tokens.push({ kind, text: (number ?? name ?? symbol)!, at, end: TOKEN.lastIndex });
  }
  return tokens;
}

const isSymbol = (token: Token | undefined, ...symbols: string[]) =>
  token?.kind === 'symbol' && symbols.includes(token.text);

const COMPARISONS = new Set(['<', '<=', '>', '>=', '==', '!=']);

function read(source: string): Node {
  const tokens = tokenize(source);
  let next = 0;
  let depth = 0;
  let nodes = 0;

  const peek = (): Token | undefined => tokens[next];
  const here = () => peek()?.at ?? source.length;

  function count(): void {
    if (++nodes > FORMULA_LIMITS.nodes) reject('tooComplex', here());
  }

  function nested<T>(parse: () => T): T {
    if (++depth > FORMULA_LIMITS.depth) reject('tooComplex', here());
    try {
      return parse();
    } finally {
      depth--;
    }
  }

  function binary(operand: () => Node, isOperator: (token: Token | undefined) => boolean): Node {
    let result = operand();
    for (let token = peek(); isOperator(token); token = peek()) {
      next++;
      count();
      result = { type: 'binary', op: token!.text as BinaryOp, left: result, right: operand() };
    }
    return result;
  }

  const comparison = (): Node =>
    binary(additive, (token) => token?.kind === 'symbol' && COMPARISONS.has(token.text));
  const additive = (): Node => binary(product, (token) => isSymbol(token, '+', '-'));
  const product = (): Node => binary(sign, (token) => isSymbol(token, '*', '/', '%'));

  function sign(): Node {
    const token = peek();
    if (!isSymbol(token, '-', '+')) return primary();
    next++;
    return nested(() => {
      const operand = sign();
      if (token!.text === '+') return operand;
      count();
      return { type: 'negate', operand };
    });
  }

  function primary(): Node {
    const token = peek();
    if (!token) return reject('unexpected', source.length);
    next++;
    count();
    if (token.kind === 'number') {
      const value = Number(token.text);
      if (value > FORMULA_LIMITS.number) return reject('number', token.at);
      return { type: 'number', value };
    }
    if (token.kind === 'name') {
      if (!isSymbol(peek(), '(')) return { type: 'variable', name: token.text };
      return call(token);
    }
    if (token.text !== '(') return reject('unexpected', token.at);
    return nested(() => {
      const inner = comparison();
      close();
      return inner;
    });
  }

  function close(): void {
    const token = peek();
    if (!token) reject('unclosed', source.length);
    else if (!isSymbol(token, ')')) reject('unexpected', token.at);
    next++;
  }

  function call(name: Token): Node {
    if (!isFunction(name.text)) return reject('unknownFunction', name.at);
    const fn = name.text;
    next++; // the opening parenthesis
    const args = nested(() => {
      const list: Node[] = [];
      if (!isSymbol(peek(), ')')) {
        list.push(comparison());
        while (isSymbol(peek(), ',')) {
          next++;
          list.push(comparison());
        }
      }
      close();
      return list;
    });
    const [least, most] = FUNCTIONS[fn];
    if (args.length < least || args.length > most) return reject('arity', name.at);
    return { type: 'call', fn, args };
  }

  const ast = comparison();
  if (next < tokens.length) reject('unexpected', tokens[next]!.at);
  return ast;
}

/** The formula as a tree, or what is wrong with it and where. */
export function parseFormula(source: string): Parsed {
  if (source.trim() === '') return { ok: false, problem: { code: 'empty', at: 0 } };
  if (source.length > FORMULA_LIMITS.length) {
    return { ok: false, problem: { code: 'tooLong', at: FORMULA_LIMITS.length } };
  }
  try {
    return { ok: true, ast: read(source) };
  } catch (error) {
    // Only `reject` throws in `read`, and the nesting is bounded: nothing else can come out.
    return { ok: false, problem: (error as Rejected).problem };
  }
}

/** The names of the variables a tree reads, each once, in the order they first appear. */
export function referencesOf(ast: Node): string[] {
  const names = new Set<string>();
  const visit = (node: Node): void => {
    switch (node.type) {
      case 'variable':
        names.add(node.name);
        break;
      case 'negate':
        visit(node.operand);
        break;
      case 'binary':
        visit(node.left);
        visit(node.right);
        break;
      case 'call':
        node.args.forEach(visit);
        break;
      case 'number':
        break;
    }
  };
  visit(ast);
  return [...names];
}

/**
 * The formula with a variable called by another name, everything else left as written (spaces
 * included). A formula that cannot be read is returned as it is.
 */
export function renameReference(source: string, from: string, to: string): string {
  let tokens: Token[];
  try {
    tokens = tokenize(source);
  } catch {
    return source;
  }
  let result = '';
  let copied = 0;
  tokens.forEach((token, index) => {
    // A name followed by a parenthesis is a function: it is never a variable.
    if (token.kind !== 'name' || token.text !== from || isSymbol(tokens[index + 1], '(')) return;
    result += source.slice(copied, token.at) + to;
    copied = token.end;
  });
  return result + source.slice(copied);
}
