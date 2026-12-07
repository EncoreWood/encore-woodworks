import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeftRight } from "lucide-react";

export default function UnitConverterTool({ tools }) {
  const { convertValue, setConvertValue, fromUnit, setFromUnit, toUnit, setToUnit, convertUnits } = tools;

  return (
    <Card className="bg-white border-0 shadow-sm max-w-md">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <ArrowLeftRight className="w-4 h-4 text-amber-600" />
          Unit Converter
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4">
        <div className="space-y-2">
          <div className="space-y-1">
            <Label className="text-xs">Value to Convert</Label>
            <Input
              value={convertValue}
              onChange={(e) => setConvertValue(e.target.value)}
              placeholder="e.g., 25.4 or 1 1/2"
              className="h-9 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">From</Label>
              <Select value={fromUnit} onValueChange={setFromUnit}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="inches">Inches</SelectItem>
                  <SelectItem value="mm">Millimeters</SelectItem>
                  <SelectItem value="fractions">Fractions</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">To</Label>
              <Select value={toUnit} onValueChange={setToUnit}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="inches">Inches</SelectItem>
                  <SelectItem value="mm">Millimeters</SelectItem>
                  <SelectItem value="fractions">Fractions</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="pt-2 mt-2 border-t">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-600">Result:</span>
            <span className="text-xl font-bold text-amber-600">{convertUnits()}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}