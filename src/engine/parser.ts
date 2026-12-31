import { CONSTANTS, type FunctionDef, findFunction } from "./catalog";
import { CalcError } from "./errors";
import { type Num, parseNum } from "./numbers";
import { type IsName, type Token, unitWord } from "./tokenizer";
import { type UnitExpr, type UnitPower, findUnit } from "./units";

export type Node =
  | { type: "num"; value: Num }
  | { type: "quantity"; value: Num; unit: UnitExpr }
  | { type: "unit"; unit: UnitExpr }
  | { type: "name"; name: string }
  | { type: "constant"; name: string }
  | { type: "previous" }
  | { type: "percent"; arg: Node }
  | { type: "negate"; arg: Node }
  | { type: "binary"; op: "+" | "-" | "*" | "/" | "mod"; left: Node; right: Node; implied?: boolean }
  | { type: "power"; base: Node; exponent: Node }
  | { type: "root"; arg: Node }
  | { type: "call"; fn: FunctionDef; args: Node[] }
  | { type: "convert"; arg: Node; unit: UnitExpr };

/** Thrown when the line simply stops too early. The screen stays quiet about it. */
export class Unfinished extends Error {}

export interface Parsed {
  node: Node;
  /** Closing brackets the person has not typed yet. */
  missingClose: number;
  /** Words Cally does not know. */
  unknown: string[];
  /** An unknown word sat next to another value with no sign between, as in ordinary text. */
  prose: boolean;
  /** The line could be read in more than one way, so the reading should be shown. */
  assumed: boolean;
  /** Units that share their letter with one of the person's names, such as h. */
  shadowed: string[];
}

/** How tightly each operator binds. Higher goes first. */
const BIND = { convert: 1, add: 10, multiply: 20, negate: 25, power: 30 };
const MAX_DEPTH = 150;

export function parse(tokens: Token[], isName: IsName, source: string): Parsed {
  const out: Omit<Parsed, "node"> = { missingClose: 0, unknown: [], prose: false, assumed: false, shadowed: [] };
  let at = 0;
  let depth = 0;

  const peek = (ahead = 0): Token | undefined => tokens[at + ahead];
  const isOp = (text: string, ahead = 0) => peek(ahead)?.type === "op" && peek(ahead)!.text === text;
  const unitAt = (ahead = 0) => {
    const token = peek(ahead);
    return token?.type === "word" ? unitWord(token.text) : null;
  };
  const isPower = (token?: Token) => token?.type === "op" && /^\^-?\d+$/.test(token.text);

  function fail(token: Token): never {
    if (token.message) throw new CalcError(token.message);
    if (token.text === ",") throw new CalcError("Use ; between inputs, because , is a decimal sign");
    if (token.text === ")") throw new CalcError("There is a ) too many here");
    throw new CalcError(`Didn't expect “${source.slice(token.start, token.end)}” here`);
  }

  function close() {
    if (isOp(")")) at++;
    else if (!peek()) out.missingClose++;
    else fail(peek()!);
  }

  /** Reads one unit with its power: m, m², m^2, s^-1. */
  function readUnitPower(): UnitPower {
    const { word, power } = unitAt()!;
    at++;
    let exponent = power;
    if (isPower(peek())) exponent *= Number(tokens[at++].text.slice(1));
    else if (isOp("^")) {
      const sign = isOp("-", 1) ? 1 : 0;
      const digits = peek(1 + sign);
      if (!digits) throw new Unfinished();
      if (digits.type === "num" && /^\d{1,2}$/.test(digits.text)) {
        exponent *= Number(digits.text) * (sign ? -1 : 1);
        at += 2 + sign;
      }
    }
    return { unit: findUnit(word)!, power: exponent };
  }

  /** Reads the unit right after a number. "72 km/h" without spaces is one unit. */
  function readUnitSuffix(): UnitExpr {
    const units: UnitPower[] = [];
    let sign = 1;
    for (;;) {
      const word = peek()!.text;
      if (isName(word)) out.shadowed.push(word);
      const read = readUnitPower();
      units.push({ ...read, power: read.power * sign });
      const op = peek();
      const tight = op?.start === tokens[at - 1].end && peek(1)?.start === op?.end;
      if (!tight || !unitAt(1) || !(isOp("/") || isOp("·"))) return units;
      sign = isOp("/") ? -1 : 1;
      at++;
    }
  }

  /** Reads the target of a conversion, such as kJ/(kg K). */
  function readTarget(): UnitExpr {
    const units: UnitPower[] = [];
    let sign = 1;
    for (;;) {
      if (!peek()) throw new Unfinished();
      if (isOp("(")) {
        at++;
        units.push(...readTarget().map((u) => ({ ...u, power: u.power * sign })));
        close();
      } else if (peek()!.type === "num" && peek()!.text === "1" && isOp("/", 1)) {
        at++;
      } else if (unitAt()) {
        const read = readUnitPower();
        units.push({ ...read, power: read.power * sign });
      } else if (peek()!.type === "word") {
        throw new CalcError(`“${peek()!.text}” isn't a unit Cally knows`);
      } else fail(peek()!);

      if (isOp("/")) { sign = -1; at++; }
      else if (isOp("*") || isOp("·")) { sign = 1; at++; }
      else if (unitAt()) sign = 1;
      else return units;
    }
  }

  function readNumber(): Node {
    const token = tokens[at++];
    if (token.grouped) out.assumed = true;
    const value = parseNum(token.text);
    if (!unitAt()) return { type: "num", value };
    const unit = readUnitSuffix();
    const node: Node = { type: "quantity", value, unit };
    // "1 h 30 min" and "5 ft 3 in" are one amount.
    if (peek()?.type === "num" && unitAt(1)) {
      out.assumed = true;
      return { type: "binary", op: "+", left: node, right: readNumber() };
    }
    return node;
  }

  function readArguments(fn: FunctionDef): Node[] {
    const args: Node[] = [];
    const first = at;
    at++;
    if (isOp(")")) throw new CalcError(`${fn.name} needs an input, as in ${fn.example}`);
    for (;;) {
      args.push(expression(0));
      if (!isOp(";")) break;
      at++;
    }
    close();
    if (args.length === 1 && fn.max > 1 && tokens.slice(first, at).some((t) => t.comma)) {
      if (fn.min > 1) throw new CalcError(`Use ; between inputs, as in ${fn.example}`);
      out.assumed = true;
    }
    if (args.length < fn.min && !peek() && out.missingClose) throw new Unfinished();
    if (args.length < fn.min || args.length > fn.max) throw new CalcError(`${fn.name} is used like ${fn.example}`);
    return args;
  }

  /** One value: a number, name, function or bracket. */
  function primary(withUnit = true): Node {
    const token = peek();
    if (!token) throw new Unfinished();
    if (token.type === "bad") fail(token);
    if (token.type === "num") {
      if (withUnit) return readNumber();
      at++;
      return { type: "num", value: parseNum(token.text) };
    }
    if (token.type === "word") {
      const { text } = token;
      if (isName(text)) { at++; return { type: "name", name: text }; }
      if (text === "ans") { at++; return { type: "previous" }; }
      if (text in CONSTANTS) { at++; return { type: "constant", name: text }; }
      const fn = findFunction(text);
      if (fn && (isOp("(", 1) || !unitAt())) {
        at++;
        if (!peek()) throw new Unfinished();
        const args = isOp("(") ? readArguments(fn) : [primary()];
        if (args.length < fn.min) throw new CalcError(`${fn.name} is used like ${fn.example}`);
        if (tokens[at - 1].text !== ")" && !out.missingClose) out.assumed = true;
        if (fn.units === "angle") out.assumed = true;
        return fn.name === "sqrt" ? { type: "root", arg: args[0] } : { type: "call", fn, args };
      }
      if (unitAt()) return { type: "unit", unit: [readUnitPower()] };
      at++;
      out.unknown.push(text);
      return { type: "name", name: text };
    }
    if (token.text === "(") {
      at++;
      if (isOp(")")) throw new CalcError("These brackets are empty");
      const inner = expression(0);
      close();
      return inner;
    }
    if (token.text === "√") {
      at++;
      // The sign covers only the next number or bracket.
      return { type: "root", arg: primary(false) };
    }
    if (token.text === "-" ) { at++; return { type: "negate", arg: primary(withUnit) }; }
    return fail(token);
  }

  const startsValue = (token?: Token) =>
    !!token && (token.type === "num" || token.type === "word" || token.text === "(" || token.text === "√");
  const isUnknown = (node: Node) => node.type === "name" && !isName(node.name);

  function expression(minimum: number): Node {
    if (++depth > MAX_DEPTH) throw new CalcError("This has too many brackets");
    let left: Node;
    if (isOp("-")) { at++; left = { type: "negate", arg: expression(BIND.negate) };
      if (left.arg.type === "power") out.assumed = true; }
    else if (isOp("+")) { at++; left = expression(BIND.negate); }
    else left = primary();

    for (;;) {
      const token = peek();
      if (!token) break;
      if (token.type === "bad") fail(token);
      const word = token.type === "word" ? token.text : "";

      if (token.text === "%" && token.type === "op") { at++; left = { type: "percent", arg: left }; continue; }
      if (isPower(token)) {
        if (BIND.power < minimum) break;
        at++;
        left = { type: "power", base: left, exponent: { type: "num", value: parseNum(token.text.slice(1).replace("-", "")) } };
        if (token.text[1] === "-") left.exponent = { type: "negate", arg: left.exponent };
        continue;
      }
      if (token.text === "^") {
        if (BIND.power < minimum) break;
        at++;
        const exponent = expression(BIND.power);
        if (exponent.type === "power") out.assumed = true;
        left = { type: "power", base: left, exponent };
        continue;
      }
      if (["to", "in", "as"].includes(word) && !isName(word)) {
        if (BIND.convert <= minimum && minimum > 0) break;
        at++;
        left = { type: "convert", arg: left, unit: readTarget() };
        continue;
      }
      if (token.type === "op" && (token.text === "+" || token.text === "-")) {
        if (BIND.add <= minimum) break;
        at++;
        const right = expression(BIND.add);
        if (right.type === "percent" && left.type !== "percent") out.assumed = true;
        left = { type: "binary", op: token.text, left, right };
        continue;
      }
      const sign = word === "of" ? "*" : word === "mod" ? "mod"
        : token.type === "op" && "*/·".includes(token.text) ? (token.text === "/" ? "/" : "*") : null;
      if (sign) {
        if (BIND.multiply <= minimum) break;
        at++;
        const right: Node = expression(BIND.multiply);
        // "1/2 m" divides by two metres, which may not be what was meant.
        if (sign === "/" && left.type === "num" && right.type === "quantity") out.assumed = true;
        left = { type: "binary", op: sign, left, right };
        continue;
      }
      if (startsValue(token)) {
        if (BIND.multiply <= minimum) break;
        const before = tokens[at - 1];
        const right = expression(BIND.multiply);
        if (isUnknown(left) || isUnknown(right)) out.prose = true;
        else if (token.type === "num" && before.text !== ")") {
          throw new CalcError(`Is a sign missing before ${source.slice(token.start, token.end)}?`);
        }
        // Next to a division it matters which part is worked out first.
        if ((left.type === "binary" && left.op === "/") || left.type === "root") out.assumed = true;
        left = { type: "binary", op: "*", left, right, implied: true };
        continue;
      }
      if (token.type === "op" && (token.text === ")" || token.text === ";") && depth > 1) break;
      fail(token);
    }
    depth--;
    return left;
  }

  const node = expression(0);
  if (peek()) fail(peek()!);
  return { node, ...out };
}
