import { useEffect, useReducer } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type Operator = "+" | "-" | "*" | "/";
type CalculatorState = {
  current: string;
  accumulator: number | null;
  pendingOperator: Operator | null;
  awaitingNext: boolean;
  expression: string;
};
type CalculatorAction =
  | { type: "digit"; value: string }
  | { type: "decimal" }
  | { type: "operator"; value: Operator }
  | { type: "equals" }
  | { type: "clear" }
  | { type: "delete" }
  | { type: "sign" }
  | { type: "percent" };

const initialState: CalculatorState = {
  current: "0",
  accumulator: null,
  pendingOperator: null,
  awaitingNext: false,
  expression: "",
};
const operatorSymbols: Record<Operator, string> = { "+": "+", "-": "−", "*": "×", "/": "÷" };

function normalized(value: number): string | null {
  if (!Number.isFinite(value)) return null;
  const rounded = Number(value.toPrecision(12));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function calculate(left: number, right: number, operator: Operator): string | null {
  if (operator === "+") return normalized(left + right);
  if (operator === "-") return normalized(left - right);
  if (operator === "*") return normalized(left * right);
  return right === 0 ? null : normalized(left / right);
}

function formatNumber(value: string): string {
  const match = value.match(/^(-?)(\d+)(\.\d*)?$/);
  if (!match) return value;
  const [, sign, integer, fraction = ""] = match;
  if (integer.length <= 3) return `${sign}${integer}${fraction}`;
  const leading = integer.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${sign}${leading},${integer.slice(-3)}${fraction}`;
}

function formatExpression(value: string): string {
  return value.replace(/-?\d+(?:\.\d*)?/g, formatNumber);
}

function reducer(state: CalculatorState, action: CalculatorAction): CalculatorState {
  switch (action.type) {
    case "digit": {
      const resetExpression = state.current === "Error"
        || (state.awaitingNext && state.accumulator === null && state.pendingOperator === null);
      if (state.current !== "Error" && !state.awaitingNext
        && state.current.replace("-", "").replace(".", "").length >= 15) return state;
      return {
        ...state,
        current: state.current === "Error" || state.awaitingNext
          ? action.value
          : state.current === "0" ? action.value : state.current + action.value,
        expression: resetExpression ? "" : state.expression,
        awaitingNext: false,
      };
    }
    case "decimal": {
      const resetExpression = state.current === "Error"
        || (state.awaitingNext && state.accumulator === null && state.pendingOperator === null);
      if (state.current !== "Error" && !state.awaitingNext && state.current.includes(".")) return state;
      return {
        ...state,
        current: state.current === "Error" || state.awaitingNext ? "0." : `${state.current}.`,
        expression: resetExpression ? "" : state.expression,
        awaitingNext: false,
      };
    }
    case "operator": {
      if (state.current === "Error") return state;
      const value = Number(state.current);
      let accumulator = value;
      let current = state.current;
      if (state.accumulator !== null && state.pendingOperator && !state.awaitingNext) {
        const result = calculate(state.accumulator, value, state.pendingOperator);
        if (result === null) return {
          ...state,
          current: "Error",
          accumulator: null,
          pendingOperator: null,
          awaitingNext: true,
          expression: "Cannot divide by zero",
        };
        accumulator = Number(result);
        current = result;
      }
      return {
        ...state,
        current,
        accumulator,
        pendingOperator: action.value,
        awaitingNext: true,
        expression: `${accumulator} ${operatorSymbols[action.value]}`,
      };
    }
    case "equals": {
      if (state.current === "Error" || state.accumulator === null || !state.pendingOperator || state.awaitingNext) return state;
      const right = Number(state.current);
      const equation = `${state.accumulator} ${operatorSymbols[state.pendingOperator]} ${right}`;
      const result = calculate(state.accumulator, right, state.pendingOperator);
      if (result === null) return {
        ...state,
        current: "Error",
        accumulator: null,
        pendingOperator: null,
        awaitingNext: true,
        expression: "Cannot divide by zero",
      };
      return {
        ...state,
        current: result,
        accumulator: null,
        pendingOperator: null,
        awaitingNext: true,
        expression: `${equation} =`,
      };
    }
    case "clear":
      return { ...state, current: "0", accumulator: null, pendingOperator: null, awaitingNext: false, expression: "" };
    case "delete": {
      if (state.current === "Error") return reducer(state, { type: "clear" });
      if (state.awaitingNext) return {
        ...state,
        current: "0",
        awaitingNext: false,
        expression: state.accumulator === null && state.pendingOperator === null ? "" : state.expression,
      };
      if (state.current.length <= 1 || (state.current.length === 2 && state.current.startsWith("-"))) {
        return { ...state, current: "0" };
      }
      const current = state.current.slice(0, -1);
      return { ...state, current: current === "-0" ? "0" : current };
    }
    case "sign":
      if (state.current === "Error" || state.current === "0") return state;
      return { ...state, current: state.current.startsWith("-") ? state.current.slice(1) : `-${state.current}` };
    case "percent": {
      if (state.current === "Error") return state;
      const original = state.current;
      return {
        ...state,
        current: normalized(Number(state.current) / 100) ?? "Error",
        expression: `${original}%`,
        awaitingNext: true,
      };
    }
  }
}

function Calculator() {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key;
      if (/^[0-9]$/.test(key)) dispatch({ type: "digit", value: key });
      else if (key === "." || key === ",") dispatch({ type: "decimal" });
      else if (["+", "-", "*", "/"].includes(key)) dispatch({ type: "operator", value: key as Operator });
      else if (key === "Enter" || key === "=") dispatch({ type: "equals" });
      else if (key === "Backspace") dispatch({ type: "delete" });
      else if (key === "Escape") dispatch({ type: "clear" });
      else if (key === "%") dispatch({ type: "percent" });
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => { document.title = "Calculator · Sajilo Dental"; }, []);

  const keys: { label: string; type: CalculatorAction["type"]; value?: string; className?: string; ariaLabel?: string }[] = [
    { label: "AC", type: "clear", className: "utility", ariaLabel: "All clear" },
    { label: "", type: "delete", className: "utility delete-key", ariaLabel: "Delete last digit" },
    { label: "%", type: "percent", className: "utility", ariaLabel: "Percent" },
    { label: "÷", type: "operator", value: "/", className: "operator", ariaLabel: "Divide" },
    { label: "7", type: "digit", value: "7" }, { label: "8", type: "digit", value: "8" },
    { label: "9", type: "digit", value: "9" },
    { label: "×", type: "operator", value: "*", className: "operator", ariaLabel: "Multiply" },
    { label: "4", type: "digit", value: "4" }, { label: "5", type: "digit", value: "5" },
    { label: "6", type: "digit", value: "6" },
    { label: "−", type: "operator", value: "-", className: "operator", ariaLabel: "Subtract" },
    { label: "1", type: "digit", value: "1" }, { label: "2", type: "digit", value: "2" },
    { label: "3", type: "digit", value: "3" },
    { label: "+", type: "operator", value: "+", className: "operator", ariaLabel: "Add" },
    { label: "+/−", type: "sign", className: "utility", ariaLabel: "Change sign" },
    { label: "0", type: "digit", value: "0" },
    { label: ".", type: "decimal", ariaLabel: "Decimal point" },
    { label: "=", type: "equals", className: "equals", ariaLabel: "Equals" },
  ];

  return (
    <div className="calculator-app">
      <main className="page">
        <div className="workspace">
          <section className="panel calculator" aria-label="Calculator">
            <div className="display" aria-live="polite" aria-atomic="true">
              <div className="expression">{formatExpression(state.expression)}</div>
              <output className="result" aria-label="Display">{formatNumber(state.current)}</output>
            </div>
            <div className="keypad" role="group" aria-label="Calculator keys">
              {keys.map((key, index) => (
                <button
                  key={`${key.type}-${key.value ?? key.label}-${index}`}
                  className={`key ${key.className ?? ""}`}
                  type="button"
                  aria-label={key.ariaLabel ?? key.label}
                  onClick={() => dispatch({ type: key.type, ...(key.value ? { value: key.value } : {}) } as CalculatorAction)}
                >
                  {key.type === "delete" ? (
                    <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
                      <path d="M9 5.5H21v13H9L3 12l6-6.5Z" />
                      <path d="m13 9 5 6m0-6-5 6" />
                    </svg>
                  ) : key.label}
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function installHostHandshake() {
  const noncePattern = /^[a-f0-9]{48}$/;
  const hashPattern = /^[a-f0-9]{64}$/;
  const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
  window.addEventListener("message", (event: MessageEvent) => {
    const data = event.data as Record<string, unknown> | null;
    if (event.source !== window.parent || !data || typeof data !== "object" || Array.isArray(data)
      || Object.keys(data).sort().join(",") !== "appId,bundleSha256,nonce,title,type,version"
      || data.type !== "dental-os:init" || data.appId !== "calculator"
      || typeof data.title !== "string" || data.title.length < 1 || data.title.length > 64
      || typeof data.version !== "string" || !versionPattern.test(data.version)
      || typeof data.nonce !== "string" || !noncePattern.test(data.nonce)
      || typeof data.bundleSha256 !== "string" || !hashPattern.test(data.bundleSha256)
      || event.ports.length !== 1) return;

    const port = event.ports[0];
    port.onmessage = () => {};
    port.start();
    port.postMessage({
      type: "app:ready",
      appId: data.appId,
      version: data.version,
      nonce: data.nonce,
      bundleSha256: data.bundleSha256,
    });
  }, { passive: true });
}

installHostHandshake();
const root = document.getElementById("root");
if (root) createRoot(root).render(<Calculator />);
