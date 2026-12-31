import { CONSTANTS } from "./catalog";
import { CalcError } from "./errors";
import { type DecimalStyle, formatNum } from "./format";
import * as N from "./numbers";
import type { Num } from "./numbers";
import type { Node } from "./parser";
import * as U from "./units";
import type { UnitExpr } from "./units";

/** A number in base units, and the unit it is shown in. */
export interface Quantity {
  value: Num;
  unit: UnitExpr;
}

export interface Context {
  lookup: (name: string) => Quantity;
  previous: () => Quantity;
}

const plain = (value: Num): Quantity => ({ value, unit: [] });
const isPlain = (q: Quantity) => U.isPlain(U.dimsOf(q.unit));
const isAngle = (q: Quantity) => U.isAngle(U.dimsOf(q.unit));

/** The number a person sees, such as 20 for 20 °C. */
export function shown(q: Quantity): Num {
  const factor = U.factorOf(q.unit);
  const value = N.div(N.sub(q.value, U.offsetOf(q.unit)), factor);
  return factor.exact ? value : N.snap(value);
}
const fromShown = (value: Num, unit: UnitExpr): Quantity => ({
  value: N.add(N.mul(value, U.factorOf(unit)), U.offsetOf(unit)), unit,
});
const mapShown = (q: Quantity, change: (value: Num) => Num) => fromShown(change(shown(q)), q.unit);

const describe = (q: Quantity) => U.describe(U.dimsOf(q.unit)) ?? U.unitText(q.unit);

/** Lets a plain number stand for degrees where the other side is an angle. */
function matchAngles(a: Quantity, b: Quantity): [Quantity, Quantity] {
  if (isAngle(a) && isPlain(b)) return [a, { value: b.value, unit: U.DEGREE }];
  if (isPlain(a) && isAngle(b)) return [{ value: a.value, unit: U.DEGREE }, b];
  return [a, b];
}
const fits = (a: Quantity, b: Quantity) => U.sameDims(U.dimsOf(a.unit), U.dimsOf(b.unit));

function add(left: Quantity, right: Quantity, sign: 1 | -1): Quantity {
  const [a, b] = matchAngles(left, right);
  if (!fits(a, b)) {
    throw new CalcError(sign > 0 ? `Can't add ${describe(a)} and ${describe(b)}` : `Can't subtract ${describe(b)} from ${describe(a)}`);
  }
  if (sign < 0) {
    // The gap between two temperatures is a number of kelvin, not a point on the scale.
    const unit = U.hasOffset(b.unit) ? U.KELVIN : a.unit;
    return { value: N.sub(a.value, b.value), unit };
  }
  return { value: N.add(a.value, N.sub(b.value, U.offsetOf(b.unit))), unit: a.unit };
}

function multiply(a: Quantity, b: Quantity): Quantity {
  if (!a.unit.length) return mapShown(b, (v) => N.mul(a.value, v));
  if (!b.unit.length) return mapShown(a, (v) => N.mul(v, b.value));
  const value = N.mul(a.value, b.value);
  return { value, unit: U.simplify([...a.unit, ...b.unit], value) };
}

function divide(a: Quantity, b: Quantity): Quantity {
  if (!b.unit.length) return mapShown(a, (v) => N.div(v, b.value));
  const value = N.div(a.value, b.value);
  return { value, unit: U.simplify([...a.unit, ...b.unit.map((u) => ({ ...u, power: -u.power }))], value) };
}

function power(base: Quantity, exponent: Quantity): Quantity {
  if (exponent.unit.length) throw new CalcError("A power has to be a plain number");
  const e = exponent.value;
  const value = N.pow(base.value, e);
  if (!base.unit.length) return plain(value);
  if (!e.exact || e.n > 100n || e.n < -100n || e.d > 100n) throw new CalcError(`Can't use that power on ${describe(base)}`);
  return withUnitPower(base, value, Number(e.n), Number(e.d));
}

function withUnitPower(base: Quantity, value: Num, n: number, d: number): Quantity {
  const unit = U.unitPower(base.unit, n, d);
  if (!unit) throw new CalcError(`Can't take that root of ${describe(base)}`);
  return { value, unit };
}

const root = (arg: Quantity, k: number) => withUnitPower(arg, N.root(arg.value, k), 1, k);

export function convert(q: Quantity, unit: UnitExpr): Quantity {
  const [source] = matchAngles(q, { value: N.ZERO, unit });
  const from = U.dimsOf(source.unit);
  const to = U.dimsOf(unit);
  if (U.sameDims(from, to)) return { value: source.value, unit };
  const value = U.withoutAngle(source.value, from, to);
  if (value) return { value: N.snap(value), unit };
  const symbols = [...source.unit, ...unit].map((u) => u.unit.symbol);
  const temperature = symbols.every((s) => ["C", "F", "K", "°C", "°F"].includes(s));
  throw new CalcError(temperature ? "For temperature, write °C or degC" : `Can't turn ${describe(source)} into ${describe({ value: N.ZERO, unit })}`);
}

export function evaluate(node: Node, context: Context): Quantity {
  const run = (n: Node) => evaluate(n, context);
  switch (node.type) {
    case "num": return plain(node.value);
    case "quantity": return fromShown(node.value, node.unit);
    case "unit": return { value: U.factorOf(node.unit), unit: U.absolute(node.unit) };
    case "constant": return plain(CONSTANTS[node.name]);
    case "name": return context.lookup(node.name);
    case "previous": return context.previous();
    case "percent": return mapShown(run(node.arg), (v) => N.div(v, N.int(100)));
    case "negate": return mapShown(run(node.arg), N.neg);
    case "power": return power(run(node.base), run(node.exponent));
    case "root": return root(run(node.arg), 2);
    case "convert": return convert(run(node.arg), node.unit);
    case "binary": {
      const left = run(node.left);
      const right = run(node.right);
      if (node.op === "*") return multiply(left, right);
      if (node.op === "/") return divide(left, right);
      if (node.op === "mod") {
        if (!fits(left, right)) throw new CalcError(`Can't mix ${describe(left)} and ${describe(right)} in mod`);
        return { value: N.mod(left.value, right.value), unit: left.unit };
      }
      const sign = node.op === "+" ? 1 : -1;
      // 100 + 10% means ten percent of the hundred.
      if (node.right.type === "percent" && node.left.type !== "percent" && !right.unit.length) {
        return mapShown(left, (v) => (sign > 0 ? N.add : N.sub)(v, N.mul(v, right.value)));
      }
      return add(left, right, sign);
    }
    case "call": {
      const { fn } = node;
      const args = node.args.map(run);
      if (fn.units === "root") {
        const degree = args[1] ? shown(args[1]) : N.int(2);
        if (!N.isInt(degree) || args[1]?.unit.length) throw new CalcError(`${fn.name} is used like ${fn.example}`);
        return root(args[0], fn.name === "cbrt" ? 3 : Number(degree.n));
      }
      if (fn.units === "keep") {
        if (args[1]?.unit.length) throw new CalcError(`${fn.name} is used like ${fn.example}`);
        return mapShown(args[0], (v) => fn.run([v, ...args.slice(1).map((a) => a.value)]));
      }
      if (fn.units === "same") {
        const odd = args.find((a) => !fits(a, args[0]));
        if (odd) throw new CalcError(`Can't compare ${describe(args[0])} and ${describe(odd)}`);
        const winner = fn.run(args.map((a) => a.value));
        return args.find((a) => N.cmp(a.value, winner) === 0)!;
      }
      if (fn.units === "angle") {
        if (!isPlain(args[0]) && !isAngle(args[0])) throw new CalcError(`${fn.name} needs an angle`);
        return plain(fn.run([args[0].value]));
      }
      if (args.some((a) => !isPlain(a))) throw new CalcError(`${fn.name} needs a plain number`);
      const value = fn.run(args.map((a) => a.value));
      return { value, unit: fn.givesAngle ? U.DEGREE : [] };
    }
  }
}

/** Degrees attach to the number; every other unit gets a space. */
export const unitGap = (unit: string) => (!unit || unit === "°" ? "" : "\u00a0");

export function quantityText(q: Quantity, style: DecimalStyle): string {
  const unit = U.unitText(q.unit);
  return formatNum(shown(q), style).text + unitGap(unit) + unit;
}

/** Writes out how the line was understood, with every assumed bracket in place. */
export function readBack(node: Node, context: Context, style: DecimalStyle): string {
  const say = (n: Node): string => {
    switch (n.type) {
      case "num": return formatNum(n.value, style).text;
      case "quantity": return quantityText(fromShown(n.value, n.unit), style);
      case "unit": return U.unitText(n.unit);
      case "name": case "constant": return n.name;
      case "previous": return quantityText(evaluate(n, context), style);
      case "percent": return `${wrap(n.arg)}%`;
      case "negate": return `−${wrap(n.arg)}`;
      case "power": return `${wrap(n.base)}^${wrap(n.exponent)}`.replace(/\^(\d)$/, (_, d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
      case "root": return `√${wrap(n.arg)}`;
      case "convert": return `${say(n.arg)} to ${U.unitText(n.unit)}`;
      case "call": {
        const degrees = n.fn.units === "angle" && isPlain(evaluate(n.args[0], context));
        return `${n.fn.name}(${n.args.map(say).join("; ")}${degrees ? "°" : ""})`;
      }
      case "binary": {
        if (n.op === "+" || n.op === "-") {
          const right = n.right.type === "percent" && n.left.type !== "percent"
            ? `${say(n.right)} of ${quantityText(evaluate(n.left, context), style)}`
            : n.right.type === "binary" && "+-".includes(n.right.op) ? wrap(n.right) : say(n.right);
          return `${say(n.left)} ${n.op === "+" ? "+" : "−"} ${right}`;
        }
        const sign = { "*": "×", "/": "÷", mod: "mod" }[n.op];
        const left = n.left.type === "binary" && n.left.op === "*" && n.op === "*" ? say(n.left) : wrap(n.left);
        const right = n.op === "/" && n.right.type === "quantity" ? `(${say(n.right)})` : wrap(n.right);
        return `${left} ${sign} ${right}`;
      }
    }
  };
  const wrap = (n: Node) =>
    ["binary", "negate", "power", "convert"].includes(n.type) ? `(${say(n)})` : say(n);
  return say(node);
}
