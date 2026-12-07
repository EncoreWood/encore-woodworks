import { useState } from "react";

/**
 * State for the shop calculator and the unit converter, kept in one place so
 * both can live in their own top-level tab and still hold their values when
 * the employee switches back and forth. Nothing here is saved anywhere.
 */
export default function useCalculatorTools() {
  // Calculator state
  const [display, setDisplay] = useState("0");
  const [previousValue, setPreviousValue] = useState(null);
  const [operation, setOperation] = useState(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);

  // Converter state
  const [convertValue, setConvertValue] = useState("");
  const [fromUnit, setFromUnit] = useState("inches");
  const [toUnit, setToUnit] = useState("mm");

  const handleNumber = (num) => {
    if (waitingForOperand) {
      setDisplay(String(num));
      setWaitingForOperand(false);
    } else {
      setDisplay(display === "0" ? String(num) : display + num);
    }
  };

  const handleDecimal = () => {
    if (waitingForOperand) {
      setDisplay("0.");
      setWaitingForOperand(false);
    } else if (display.indexOf(".") === -1) {
      setDisplay(display + ".");
    }
  };

  const calculate = (firstValue, secondValue, op) => {
    switch (op) {
      case "+":
        return firstValue + secondValue;
      case "-":
        return firstValue - secondValue;
      case "*":
        return firstValue * secondValue;
      case "/":
        return firstValue / secondValue;
      default:
        return secondValue;
    }
  };

  const handleOperation = (nextOperation) => {
    const inputValue = parseFloat(display);

    if (previousValue === null) {
      setPreviousValue(inputValue);
    } else if (operation) {
      const currentValue = previousValue || 0;
      const newValue = calculate(currentValue, inputValue, operation);
      setDisplay(String(newValue));
      setPreviousValue(newValue);
    }

    setWaitingForOperand(true);
    setOperation(nextOperation);
  };

  const handleEquals = () => {
    const inputValue = parseFloat(display);

    if (operation && previousValue !== null) {
      const newValue = calculate(previousValue, inputValue, operation);
      setDisplay(String(newValue));
      setPreviousValue(null);
      setOperation(null);
      setWaitingForOperand(true);
    }
  };

  const handleClear = () => {
    setDisplay("0");
    setPreviousValue(null);
    setOperation(null);
    setWaitingForOperand(false);
  };

  const handleBackspace = () => {
    if (!waitingForOperand) {
      const newDisplay = display.slice(0, -1);
      setDisplay(newDisplay || "0");
    }
  };

  // Unit conversion
  const decimalToFraction = (decimal) => {
    const tolerance = 1.0e-6;
    let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
    let b = decimal;

    do {
      let a = Math.floor(b);
      let aux = h1;
      h1 = a * h1 + h2;
      h2 = aux;
      aux = k1;
      k1 = a * k1 + k2;
      k2 = aux;
      b = 1 / (b - a);
    } while (Math.abs(decimal - h1 / k1) > decimal * tolerance);

    return `${h1}/${k1}`;
  };

  const convertUnits = () => {
    const value = parseFloat(convertValue);
    if (!value) return "0";

    let result;

    // Convert to inches first
    let inches;
    if (fromUnit === "inches") inches = value;
    else if (fromUnit === "mm") inches = value / 25.4;
    else if (fromUnit === "fractions") {
      // Parse fraction like "3/4" or "1 1/2"
      const parts = convertValue.trim().split(/\s+/);
      let whole = 0;
      let frac = 0;

      if (parts.length === 2) {
        whole = parseFloat(parts[0]);
        const fracParts = parts[1].split("/");
        frac = parseFloat(fracParts[0]) / parseFloat(fracParts[1]);
      } else {
        const fracParts = parts[0].split("/");
        if (fracParts.length === 2) {
          frac = parseFloat(fracParts[0]) / parseFloat(fracParts[1]);
        } else {
          whole = parseFloat(parts[0]);
        }
      }
      inches = whole + frac;
    }

    // Convert to target unit
    if (toUnit === "inches") {
      result = inches.toFixed(4);
    } else if (toUnit === "mm") {
      result = (inches * 25.4).toFixed(2);
    } else if (toUnit === "fractions") {
      const whole = Math.floor(inches);
      const decimal = inches - whole;
      const fraction = decimalToFraction(decimal);
      result = whole > 0 ? `${whole} ${fraction}` : fraction;
    }

    return result;
  };

  return {
    display,
    convertValue,
    setConvertValue,
    fromUnit,
    setFromUnit,
    toUnit,
    setToUnit,
    handleNumber,
    handleDecimal,
    handleOperation,
    handleEquals,
    handleClear,
    handleBackspace,
    convertUnits,
  };
}