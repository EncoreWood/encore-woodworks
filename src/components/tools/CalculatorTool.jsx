import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calculator, Delete } from "lucide-react";

export default function CalculatorTool({ tools }) {
  const { display, handleNumber, handleDecimal, handleOperation, handleEquals, handleClear, handleBackspace } = tools;

  return (
    <Card className="bg-white border-0 shadow-sm max-w-md">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Calculator className="w-4 h-4 text-amber-600" />
          Calculator
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4">
        <div className="space-y-2">
          <div className="bg-slate-900 text-white p-3 rounded-lg text-right text-2xl font-mono mb-2 min-h-[50px] flex items-center justify-end break-all">
            {display}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            <Button variant="outline" onClick={handleClear} className="h-10 text-xs text-red-600">
              AC
            </Button>
            <Button variant="outline" onClick={handleBackspace} className="h-10 text-xs">
              <Delete className="w-3 h-3" />
            </Button>
            <Button variant="outline" onClick={() => handleOperation("/")} className="h-10 text-xs text-amber-600">
              ÷
            </Button>
            <Button variant="outline" onClick={() => handleOperation("*")} className="h-10 text-xs text-amber-600">
              ×
            </Button>

            <Button variant="outline" onClick={() => handleNumber(7)} className="h-10 text-xs">
              7
            </Button>
            <Button variant="outline" onClick={() => handleNumber(8)} className="h-10 text-xs">
              8
            </Button>
            <Button variant="outline" onClick={() => handleNumber(9)} className="h-10 text-xs">
              9
            </Button>
            <Button variant="outline" onClick={() => handleOperation("-")} className="h-10 text-xs text-amber-600">
              −
            </Button>

            <Button variant="outline" onClick={() => handleNumber(4)} className="h-10 text-xs">
              4
            </Button>
            <Button variant="outline" onClick={() => handleNumber(5)} className="h-10 text-xs">
              5
            </Button>
            <Button variant="outline" onClick={() => handleNumber(6)} className="h-10 text-xs">
              6
            </Button>
            <Button variant="outline" onClick={() => handleOperation("+")} className="h-10 text-xs text-amber-600">
              +
            </Button>

            <Button variant="outline" onClick={() => handleNumber(1)} className="h-10 text-xs">
              1
            </Button>
            <Button variant="outline" onClick={() => handleNumber(2)} className="h-10 text-xs">
              2
            </Button>
            <Button variant="outline" onClick={() => handleNumber(3)} className="h-10 text-xs">
              3
            </Button>
            <Button
              variant="default"
              onClick={handleEquals}
              className="h-10 row-span-2 bg-amber-600 hover:bg-amber-700 text-xs"
            >
              =
            </Button>

            <Button variant="outline" onClick={() => handleNumber(0)} className="h-10 text-xs col-span-2">
              0
            </Button>
            <Button variant="outline" onClick={handleDecimal} className="h-10 text-xs">
              .
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}