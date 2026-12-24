import { LIMITS } from './protocol.ts'

export class ExpressionError extends Error {}

export type Scope = Readonly<Record<string, unknown>>

type TokenKind = 'number' | 'string' | 'name' | 'op' | 'end'
interface Token {
  kind: TokenKind
  value: string
  pos: number
}

const OPERATORS = [
  '===', '!==', '==', '!=', '<=', '>=', '&&', '||', '**',
  '+', '-', '*', '/', '%', '<', '>', '!', '?', ':', ',', '.', '(', ')', '[', ']',
]

function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < source.length) {
    const ch = source[i]!
    if (/\s/.test(ch)) {
      i++
      continue
    }
    const number = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(source.slice(i))
    if (number) {
      tokens.push({ kind: 'number', value: number[0], pos: i })
      i += number[0].length
      continue
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1
      let out = ''
      let closed = false
      while (j < source.length) {
        const c = source[j]!
        if (c === ch) {
          closed = true
          break
        }
        if (c === '\\') {
          const next = source[j + 1]
          if (next === undefined) break
          if (next === 'n') out += '\n'
          else if (next === 't') out += '\t'
          else if (next === 'r') out += '\r'
          else out += next
          j += 2
          continue
        }
        out += c
        j++
      }
      if (!closed) throw new ExpressionError('Unterminated string at ' + i)
      tokens.push({ kind: 'string', value: out, pos: i })
      i = j + 1
      continue
    }
    const name = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(source.slice(i))
    if (name) {
      tokens.push({ kind: 'name', value: name[0], pos: i })
      i += name[0].length
      continue
    }
    let op = ''
    for (const candidate of OPERATORS) {
      if (source.startsWith(candidate, i)) {
        op = candidate
        break
      }
    }
    if (!op) throw new ExpressionError('Unexpected character "' + ch + '" at ' + i)
    tokens.push({ kind: 'op', value: op, pos: i })
    i += op.length
  }
  tokens.push({ kind: 'end', value: '', pos: source.length })
  return tokens
}

type Ast =
  | { kind: 'lit'; value: unknown }
  | { kind: 'name'; name: string }
  | { kind: 'array'; items: Ast[] }
  | { kind: 'unary'; op: string; value: Ast }
  | { kind: 'binary'; op: string; left: Ast; right: Ast }
  | { kind: 'ternary'; test: Ast; yes: Ast; no: Ast }
  | { kind: 'call'; name: string; args: Ast[] }
  | { kind: 'member'; object: Ast; property: string }
  | { kind: 'index'; object: Ast; index: Ast }

class Parser {
  private tokens: Token[]
  private pos = 0

  constructor(source: string) {
    this.tokens = tokenize(source)
  }

  private peek(): Token {
    return this.tokens[this.pos]!
  }

  private next(): Token {
    return this.tokens[this.pos++]!
  }

  private isOp(value: string): boolean {
    const token = this.peek()
    return token.kind === 'op' && token.value === value
  }

  private expectOp(value: string): void {
    if (!this.isOp(value)) throw new ExpressionError('Expected "' + value + '" near ' + this.peek().pos)
    this.pos++
  }

  parse(): Ast {
    const node = this.ternary()
    if (this.peek().kind !== 'end') {
      throw new ExpressionError('Unexpected token "' + this.peek().value + '" at ' + this.peek().pos)
    }
    return node
  }

  private ternary(): Ast {
    const test = this.logicalOr()
    if (!this.isOp('?')) return test
    this.next()
    const yes = this.ternary()
    this.expectOp(':')
    const no = this.ternary()
    return { kind: 'ternary', test, yes, no }
  }

  private logicalOr(): Ast {
    let left = this.logicalAnd()
    while (this.isOp('||')) {
      this.next()
      left = { kind: 'binary', op: '||', left, right: this.logicalAnd() }
    }
    return left
  }

  private logicalAnd(): Ast {
    let left = this.equality()
    while (this.isOp('&&')) {
      this.next()
      left = { kind: 'binary', op: '&&', left, right: this.equality() }
    }
    return left
  }

  private equality(): Ast {
    let left = this.comparison()
    while (this.isOp('==') || this.isOp('===') || this.isOp('!=') || this.isOp('!==')) {
      const op = this.next().value
      left = { kind: 'binary', op, left, right: this.comparison() }
    }
    return left
  }

  private comparison(): Ast {
    let left = this.additive()
    while (this.isOp('<') || this.isOp('<=') || this.isOp('>') || this.isOp('>=')) {
      const op = this.next().value
      left = { kind: 'binary', op, left, right: this.additive() }
    }
    return left
  }

  private additive(): Ast {
    let left = this.multiplicative()
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.next().value
      left = { kind: 'binary', op, left, right: this.multiplicative() }
    }
    return left
  }

  private multiplicative(): Ast {
    let left = this.unary()
    while (this.isOp('*') || this.isOp('/') || this.isOp('%')) {
      const op = this.next().value
      left = { kind: 'binary', op, left, right: this.unary() }
    }
    return left
  }

  private unary(): Ast {
    if (this.isOp('-') || this.isOp('+') || this.isOp('!')) {
      const op = this.next().value
      return { kind: 'unary', op, value: this.unary() }
    }
    return this.power()
  }

  private power(): Ast {
    const left = this.postfix()
    if (this.isOp('**')) {
      this.next()
      return { kind: 'binary', op: '**', left, right: this.unary() }
    }
    return left
  }

  private postfix(): Ast {
    let node = this.primary()
    for (;;) {
      if (this.isOp('.')) {
        this.next()
        const property = this.next()
        if (property.kind !== 'name') throw new ExpressionError('Expected property name at ' + property.pos)
        node = { kind: 'member', object: node, property: property.value }
      } else if (this.isOp('[')) {
        this.next()
        const index = this.ternary()
        this.expectOp(']')
        node = { kind: 'index', object: node, index }
      } else if (
        this.isOp('(') &&
        node.kind === 'member' &&
        node.object.kind === 'name' &&
        node.object.name === 'Math'
      ) {
        this.next()
        const property = node.property
        const args = this.args()
        node = { kind: 'call', name: 'Math.' + property, args }
      } else {
        return node
      }
    }
  }

  private primary(): Ast {
    const token = this.next()
    if (token.kind === 'number') return { kind: 'lit', value: Number(token.value) }
    if (token.kind === 'string') return { kind: 'lit', value: token.value }
    if (token.kind === 'name') {
      if (token.value === 'true') return { kind: 'lit', value: true }
      if (token.value === 'false') return { kind: 'lit', value: false }
      if (token.value === 'null') return { kind: 'lit', value: null }
      if (this.isOp('(')) {
        this.next()
        const args = this.args()
        return { kind: 'call', name: token.value, args }
      }
      return { kind: 'name', name: token.value }
    }
    if (token.kind === 'op' && token.value === '(') {
      const node = this.ternary()
      this.expectOp(')')
      return node
    }
    if (token.kind === 'op' && token.value === '[') {
      const items: Ast[] = []
      if (!this.isOp(']')) {
        for (;;) {
          items.push(this.ternary())
          if (this.isOp(',')) {
            this.next()
            if (this.isOp(']')) break
            continue
          }
          break
        }
      }
      this.expectOp(']')
      return { kind: 'array', items }
    }
    throw new ExpressionError('Unexpected token "' + token.value + '" at ' + token.pos)
  }

  private args(): Ast[] {
    const args: Ast[] = []
    if (this.isOp(')')) {
      this.next()
      return args
    }
    for (;;) {
      args.push(this.ternary())
      if (this.isOp(',')) {
        this.next()
        continue
      }
      this.expectOp(')')
      return args
    }
  }
}

const FUNCTIONS: Record<string, (...args: unknown[]) => unknown> = {
  min: (...args) => Math.min(...args.map(toNumber)),
  max: (...args) => Math.max(...args.map(toNumber)),
  round: (value, digits) => {
    const factor = digits === undefined ? 1 : 10 ** toInteger(digits)
    return Math.round(toNumber(value) * factor) / factor
  },
  floor: (value) => Math.floor(toNumber(value)),
  ceil: (value) => Math.ceil(toNumber(value)),
  abs: (value) => Math.abs(toNumber(value)),
  sqrt: (value) => Math.sqrt(toNumber(value)),
  pow: (base, power) => toNumber(base) ** toNumber(power),
  clamp: (value, low, high) => Math.min(toNumber(high), Math.max(toNumber(low), toNumber(value))),
  sum: (...args) => args.reduce((total: number, item) => total + toNumber(item), 0),
  avg: (...args) => (args.length < 1 ? NaN : args.reduce((total: number, item) => total + toNumber(item), 0) / args.length),
  if: (condition, yes, no) => (truthy(condition) ? yes : no),
}

const MATH_NAMES = new Set(['min', 'max', 'round', 'floor', 'ceil', 'abs', 'sqrt', 'pow'])

export function truthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0
  return Boolean(value)
}

function toNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  throw new ExpressionError('Expected a number')
}

function toInteger(value: unknown): number {
  const number = toNumber(value)
  if (!Number.isInteger(number)) throw new ExpressionError('Expected an integer')
  return number
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  if (abs !== 0 && (abs >= 1e12 || abs < 1e-6)) return value.toExponential(2)
  const rounded = Math.round(value * 1000) / 1000
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return formatNumber(value)
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(formatValue).join(', ')
  return String(value)
}

function evaluate(node: Ast, scope: Scope, depth: number): unknown {
  if (depth > 40) throw new ExpressionError('Expression is too deep')
  switch (node.kind) {
    case 'lit':
      return node.value
    case 'name': {
      if (node.name === 'Math') return { __math: true }
      if (node.name === 'PI') return Math.PI
      if (node.name === 'E') return Math.E
      if (Object.prototype.hasOwnProperty.call(scope, node.name)) return scope[node.name]
      throw new ExpressionError('Unknown name "' + node.name + '"')
    }
    case 'array':
      return node.items.map((item) => evaluate(item, scope, depth + 1))
    case 'unary': {
      const value = evaluate(node.value, scope, depth + 1)
      if (node.op === '-') return -toNumber(value)
      if (node.op === '+') return toNumber(value)
      return !truthy(value)
    }
    case 'ternary':
      return truthy(evaluate(node.test, scope, depth + 1))
        ? evaluate(node.yes, scope, depth + 1)
        : evaluate(node.no, scope, depth + 1)
    case 'binary': {
      if (node.op === '&&') {
        const left = evaluate(node.left, scope, depth + 1)
        return truthy(left) ? evaluate(node.right, scope, depth + 1) : left
      }
      if (node.op === '||') {
        const left = evaluate(node.left, scope, depth + 1)
        return truthy(left) ? left : evaluate(node.right, scope, depth + 1)
      }
      const left = evaluate(node.left, scope, depth + 1)
      const right = evaluate(node.right, scope, depth + 1)
      switch (node.op) {
        case '+':
          if (typeof left === 'string' || typeof right === 'string') {
            return formatValue(left) + formatValue(right)
          }
          return toNumber(left) + toNumber(right)
        case '-':
          return toNumber(left) - toNumber(right)
        case '*':
          return toNumber(left) * toNumber(right)
        case '/':
          return toNumber(left) / toNumber(right)
        case '%':
          return toNumber(left) % toNumber(right)
        case '**':
          return toNumber(left) ** toNumber(right)
        case '<':
          return typeof left === 'string' && typeof right === 'string' ? left < right : toNumber(left) < toNumber(right)
        case '<=':
          return typeof left === 'string' && typeof right === 'string' ? left <= right : toNumber(left) <= toNumber(right)
        case '>':
          return typeof left === 'string' && typeof right === 'string' ? left > right : toNumber(left) > toNumber(right)
        case '>=':
          return typeof left === 'string' && typeof right === 'string' ? left >= right : toNumber(left) >= toNumber(right)
        case '==':
        case '===':
          return left === right
        case '!=':
        case '!==':
          return left !== right
        default:
          throw new ExpressionError('Unknown operator "' + node.op + '"')
      }
    }
    case 'member': {
      if (node.object.kind === 'name' && node.object.name === 'Math') {
        throw new ExpressionError('Math value must be called')
      }
      const object = evaluate(node.object, scope, depth + 1)
      if (object && typeof object === 'object' && (object as { __math?: boolean }).__math) {
        const mathName = node.property
        if (!MATH_NAMES.has(mathName)) throw new ExpressionError('Unknown Math.' + mathName)
        return { __fn: 'Math.' + mathName }
      }
      if (Array.isArray(object) && node.property === 'length') return object.length
      if (typeof object === 'string' && node.property === 'length') return object.length
      throw new ExpressionError('Unsupported property "' + node.property + '"')
    }
    case 'index': {
      const object = evaluate(node.object, scope, depth + 1)
      const index = evaluate(node.index, scope, depth + 1)
      if (Array.isArray(object) || typeof object === 'string') {
        const position = toInteger(index)
        if (position < 0 || position >= object.length) return undefined
        return object[position]
      }
      throw new ExpressionError('Only arrays and strings can be indexed')
    }
    case 'call': {
      const name = node.name.startsWith('Math.') ? node.name.slice(5) : node.name
      if (!Object.hasOwn(FUNCTIONS, name)) throw new ExpressionError('Unknown function "' + node.name + '"')
      const args = node.args.map((arg) => evaluate(arg, scope, depth + 1))
      return FUNCTIONS[name]!(...args)
    }
  }
}

function parseExpression(source: string): Ast {
  if (source.length > LIMITS.expressionChars) throw new ExpressionError('Expression is too long')
  if (!source.trim()) throw new ExpressionError('Expression is empty')
  return new Parser(source).parse()
}

export function evalExpression(source: string, scope: Scope = {}): unknown {
  return evaluate(parseExpression(source), scope, 0)
}

const ONLY_EXPRESSION = /^\s*\{\{([\s\S]*?)\}\}\s*$/
const EXPRESSION_SPAN = /\{\{([\s\S]*?)\}\}/g

export function evalDynamic(value: unknown, scope: Scope): unknown {
  if (typeof value !== 'string') return value
  const only = ONLY_EXPRESSION.exec(value)
  if (only && !only[1]!.includes('}}')) return evalExpression(only[1]!, scope)
  if (!value.includes('{{')) return value
  return evalText(value, scope)
}

export function evalText(value: unknown, scope: Scope): string {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'string') return formatValue(value)
  if (!value.includes('{{')) return value
  return value.replace(EXPRESSION_SPAN, (_match, source: string) => formatValue(evalExpression(source, scope)))
}

export function evalNumber(value: unknown, scope: Scope, fallback = 0): number {
  const resolved = evalDynamic(value, scope)
  if (typeof resolved === 'number' && Number.isFinite(resolved)) return resolved
  if (typeof resolved === 'string' && resolved.trim() !== '') {
    const parsed = Number(resolved)
    if (Number.isFinite(parsed)) return parsed
  }
  if (typeof resolved === 'boolean') return resolved ? 1 : 0
  return fallback
}

export function evalBoolean(value: unknown, scope: Scope): boolean {
  return truthy(evalDynamic(value, scope))
}
