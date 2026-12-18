import useIsPhone from "@/hooks/useIsPhone";
import { cn } from "@/lib/utils";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * One detail surface with two presentations: a swipe-to-dismiss bottom sheet
 * with a sticky action bar on phones, and the normal centred dialog on iPad and
 * desktop. Callers write their content once and get the right shell.
 */
export default function ResponsiveDetail({
  open,
  onOpenChange,
  title,
  description,
  actions,
  children,
  className,
}) {
  const isPhone = useIsPhone();

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
        <DrawerContent
          className={cn("flex max-h-[90vh] flex-col overflow-hidden", className)}
        >
          <DrawerHeader className="shrink-0 px-4 pb-2 pt-0 text-left">
            <DrawerTitle className="text-base font-semibold leading-tight text-slate-900">
              {title}
            </DrawerTitle>
            {description && (
              <p className="text-[11px] leading-tight text-slate-500">{description}</p>
            )}
          </DrawerHeader>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">
            {children}
          </div>

          {actions && (
            <div
              className="shrink-0 border-t border-slate-200 bg-white px-3 py-2"
              style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))" }}
            >
              {actions}
            </div>
          )}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-h-[90vh] overflow-y-auto", className)}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        {children}

        {actions && <DialogFooter>{actions}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}