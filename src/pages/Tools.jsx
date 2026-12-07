import { useState } from "react";
import { ArrowLeftRight, Box, Calculator, Circle, LayoutGrid, Scissors, Triangle } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SheetOptimizerLauncher from "@/components/tools/SheetOptimizerLauncher";
import DrawerBoxTool from "@/components/tools/drawer-box/DrawerBoxTool";
import CalculatorTool from "@/components/tools/CalculatorTool";
import UnitConverterTool from "@/components/tools/UnitConverterTool";
import AngleCalculator from "@/components/sop/AngleCalculator";
import CircleCalculator from "@/components/sop/CircleCalculator";
import KerfCalculator from "@/components/sop/KerfCalculator";
import useCalculatorTools from "@/components/tools/useCalculatorTools";

// Every tool on this page gets its own top-level tab. Sheet Optimizer is first
// and opens by default.
const TOOLS = [
  { value: "sheet-optimizer", label: "Sheet Optimizer", Icon: LayoutGrid },
  { value: "drawer-box", label: "Drawer Box", Icon: Box },
  { value: "calculator", label: "Calculator", Icon: Calculator },
  { value: "unit-converter", label: "Unit Converter", Icon: ArrowLeftRight },
  { value: "angle", label: "Angle", Icon: Triangle },
  { value: "circle", label: "Circle", Icon: Circle },
  { value: "kerf", label: "Kerf", Icon: Scissors },
];

// Panels stay mounted (forceMount) so typed inputs and results survive tab
// switches; only the selected one is shown.
const panelClass = "mt-0 data-[state=inactive]:hidden";

export default function Tools() {
  // Calculator and converter share their state here, above both tabs.
  const calculatorTools = useCalculatorTools();
  const [activeTool, setActiveTool] = useState("sheet-optimizer");

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-gray-50 to-slate-200 p-4 sm:p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6 sm:mb-8">
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Tools &amp; Calculators</h1>
          <p className="text-slate-500 mt-1">Woodworking calculators and shop tools</p>
        </div>

        <Tabs value={activeTool} onValueChange={setActiveTool} className="w-full">
          <TabsList className="mb-6 grid h-auto w-full grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white/80 p-2 shadow-sm backdrop-blur sm:flex sm:flex-wrap sm:items-stretch">
            {TOOLS.map(({ value, label, Icon }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="h-auto min-h-[44px] gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-2 text-[11px] font-medium text-slate-600 shadow-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-amber-500 sm:flex-none sm:px-3 sm:text-sm data-[state=active]:border-amber-600 data-[state=active]:bg-amber-600 data-[state=active]:text-white data-[state=active]:shadow-sm"
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="sheet-optimizer" forceMount className={panelClass}>
            <SheetOptimizerLauncher />
          </TabsContent>

          <TabsContent value="drawer-box" forceMount className={panelClass}>
            <DrawerBoxTool />
          </TabsContent>

          <TabsContent value="calculator" forceMount className={panelClass}>
            <CalculatorTool tools={calculatorTools} />
          </TabsContent>

          <TabsContent value="unit-converter" forceMount className={panelClass}>
            <UnitConverterTool tools={calculatorTools} />
          </TabsContent>

          <TabsContent value="angle" forceMount className={panelClass}>
            <div className="max-w-xl">
              <AngleCalculator />
            </div>
          </TabsContent>

          <TabsContent value="circle" forceMount className={panelClass}>
            <div className="max-w-xl">
              <CircleCalculator />
            </div>
          </TabsContent>

          <TabsContent value="kerf" forceMount className={panelClass}>
            <div className="max-w-xl">
              <KerfCalculator />
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}