import { useMemo, useState, type FormEvent } from "react";
import { AdminLayout } from "@/components/AdminLayout";
import { StatusBadge } from "@/components/StatusBadge";
import { FilterBar, type FilterField } from "@/components/FilterBar";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { BookOpen, Calendar, XCircle, Lock, Unlock, Octagon, MoreHorizontal, ChevronDown } from "lucide-react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { admin as adminApi, type AdminPackage } from "@/lib/api";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { formatCredits } from "@/lib/format";
import { LANG, FILTER_OPTIONS, planStatusLabel } from "@/lib/language";
import { PlanCycleDetails } from "@/components/PlanCycleDetails";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DEFAULT_DAYS_BETWEEN_CYCLES, formatCycleDate, resolveNextCycleDate } from "@/lib/cycle-schedule";
import {
  DEFAULT_PLAN_TYPE,
  findPlanOption,
  getPlanCatalog,
  matchesPlanFilter,
  planFilterOptions,
  planLabel,
  roiPercentageForFilter,
  type AdminPlanOption,
} from "@/lib/plan-options";
import { usePlanCatalog } from "@/hooks/usePlanCatalog";
import { BUSINESS_CONTRIBUTORS, LEGACY_CONTRIBUTOR, LEGACY_CONTRIBUTOR_LABEL } from "@/lib/business-contributors";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

function SetChequeNumberControl({ pkg }: { pkg: AdminPackage }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const mutation = useMutation({
    mutationFn: (chequeNumber: string) =>
      adminApi.setChequeNumber(pkg.packageId, { chequeNumber }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-packages"] });
      toast({ title: LANG.plans.chequeNumberSaved });
    },
    onError: (err: Error) => {
      toast({ title: LANG.plans.chequeNumberSaveFailed, description: err.message, variant: "destructive" });
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const chequeNumber = value.trim();
    if (!chequeNumber || mutation.isPending) return;
    mutation.mutate(chequeNumber);
  };

  return (
    <form onSubmit={submit} className="flex items-center gap-1.5">
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={32}
        placeholder={LANG.plans.chequeNumber}
        aria-label={LANG.plans.chequeNumber}
        className="h-8 min-w-0 flex-1 rounded-md border-border/70 bg-background px-2.5 text-xs shadow-none focus-visible:ring-1 focus-visible:ring-accent"
      />
      <Button
        type="submit"
        size="sm"
        className="h-8 shrink-0 rounded-md bg-accent px-3 text-xs text-accent-foreground hover:bg-accent/90"
        disabled={!value.trim() || mutation.isPending}
      >
        {mutation.isPending ? LANG.common.updating : LANG.plans.saveChequeNumber}
      </Button>
    </form>
  );
}

function SetContributorControl({ pkg }: { pkg: AdminPackage }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const mutation = useMutation({
    mutationFn: (businessAddedBy: string) =>
      adminApi.setBusinessContributor(pkg.packageId, { businessAddedBy }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-packages"] });
      toast({ title: LANG.plans.contributorSaved });
    },
    onError: (err: Error) => {
      toast({ title: LANG.plans.contributorSaveFailed, description: err.message, variant: "destructive" });
    },
  });

  return (
    <div className="flex items-center gap-1.5">
      <Select value={value || undefined} onValueChange={setValue}>
        <SelectTrigger
          className="h-8 min-w-0 flex-1 rounded-md border-border/70 bg-background px-2.5 text-xs shadow-none focus:ring-1 focus:ring-accent"
          aria-label={LANG.plans.businessAddedBy}
        >
          <SelectValue placeholder={LANG.plans.businessAddedBy} />
        </SelectTrigger>
        <SelectContent className="z-[80]">
          {BUSINESS_CONTRIBUTORS.map((contributor) => (
            <SelectItem key={contributor.id} value={contributor.id}>
              {contributor.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        size="sm"
        className="h-8 shrink-0 rounded-md bg-accent px-3 text-xs text-accent-foreground hover:bg-accent/90"
        disabled={!value || mutation.isPending}
        onClick={() => mutation.mutate(value)}
      >
        {mutation.isPending ? LANG.common.updating : LANG.plans.saveContributor}
      </Button>
    </div>
  );
}

const STOP_REASON_OPTIONS = [
  "User Requested Closure",
  "Administrative Action",
  "Account Inactive",
  "Other",
] as const;

/* ── Stop Plan Modal ─────────────────────────────────────────── */
interface StopPlanModalProps { pkg: AdminPackage; onClose: () => void; onSuccess: () => void; }

function StopPlanModal({ pkg, onClose, onSuccess }: StopPlanModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [reasonPreset, setReasonPreset] = useState<string>(STOP_REASON_OPTIONS[0]);
  const [otherReason, setOtherReason] = useState("");
  const stopReason = reasonPreset === "Other" ? otherReason.trim() : reasonPreset;

  const mutation = useMutation({
    mutationFn: () => adminApi.stopPackage(pkg.packageId, { stopReason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-packages"] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast({ title: LANG.toast.planStopped });
      onSuccess();
      onClose();
    },
    onError: (err: Error) => {
      toast({ title: LANG.toast.planStopFailed, description: err.message, variant: "destructive" });
    },
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{LANG.admin.stopPlanTitle}</DialogTitle>
          <DialogDescription>{LANG.admin.stopPlanFor(pkg.userName)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>{LANG.admin.stopReason}</Label>
            <Select value={reasonPreset} onValueChange={setReasonPreset}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STOP_REASON_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {reasonPreset === "Other" && (
            <div className="space-y-2">
              <Label htmlFor="stop-other">{LANG.admin.stopReasonOther}</Label>
              <Textarea
                id="stop-other"
                required
                rows={3}
                value={otherReason}
                onChange={(e) => setOtherReason(e.target.value)}
                placeholder={LANG.admin.stopReasonOtherPlaceholder}
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{LANG.common.cancel}</Button>
          <Button
            variant="destructive"
            disabled={!stopReason || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? LANG.common.processing : LANG.admin.stopPlan}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Edit Plan Modal (pre-ROI) ─────────────────────────────────────────── */
interface EditPlanModalProps { pkg: AdminPackage; onClose: () => void; onSuccess: () => void; }

function EditPlanModal({ pkg, onClose, onSuccess }: EditPlanModalProps) {
  const planCatalog = usePlanCatalog();
  const plans = planCatalog.data ?? getPlanCatalog();
  const initialPlanType = findPlanOption(pkg.roiPercentage, pkg.planType)?.planType
    ?? pkg.planType
    ?? DEFAULT_PLAN_TYPE;
  const currentDate = pkg.assignedDate.slice(0, 10);
  const [principal, setPrincipal] = useState(String(pkg.principalAmount));
  const [planType, setPlanType] = useState(initialPlanType);
  const [date, setDate] = useState(currentDate);
  const [error, setError] = useState("");
  const selectedPlan: AdminPlanOption | undefined = plans.find((opt) => opt.planType === planType);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => {
      const body: {
        assignedDate?: string;
        principalAmount?: number;
        roiPercentage?: number;
        planType?: string;
      } = {};
      const parsedPrincipal = Number(principal);
      if (parsedPrincipal !== pkg.principalAmount) {
        body.principalAmount = parsedPrincipal;
      }
      if (date !== currentDate) {
        body.assignedDate = new Date(date).toISOString();
      }
      if (selectedPlan && planType !== initialPlanType) {
        body.roiPercentage = selectedPlan.roiPercentage;
        body.planType = selectedPlan.planType;
      }
      return adminApi.updatePackagePlan(pkg.packageId, body);
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin-packages"] }); onSuccess(); onClose(); },
    onError: (err: Error) => setError(err.message),
  });

  const unchanged =
    Number(principal) === pkg.principalAmount &&
    planType === initialPlanType &&
    date === currentDate;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (unchanged) return;
    if (!principal || Number(principal) <= 0) {
      setError("Contribution amount must be positive");
      return;
    }
    mutation.mutate();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><h3 className="text-lg font-semibold">{LANG.plans.editAssignmentDate}</h3></DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1 text-sm text-muted-foreground">
            <p><span className="font-medium text-foreground">{LANG.plans.userLabel}</span> {pkg.userName}</p>
            <p><span className="font-medium text-foreground">{LANG.plans.cyclesCompletedLabel}</span> {pkg.cyclesCompleted}/{pkg.totalCycles ?? pkg.durationMonths ?? 1}</p>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-principal">{LANG.plans.contributionAmount}</Label>
              <Input
                id="edit-principal"
                type="number"
                min={1}
                required
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{LANG.plans.planTypeLabel}</Label>
              {planCatalog.isError && (
                <p className="text-sm text-destructive">{planCatalog.error.message}</p>
              )}
              <Select value={planType} onValueChange={setPlanType} disabled={plans.length === 0}>
                <SelectTrigger><SelectValue placeholder={LANG.plans.selectRewardPercent} /></SelectTrigger>
                <SelectContent>
                  {plans.map((opt) => (
                    <SelectItem key={opt.planType} value={opt.planType}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="assignedDate">{LANG.plans.newAssignmentDate}</Label>
              <Input id="assignedDate" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              <p className="text-xs text-muted-foreground">{LANG.plans.editPlanHint}</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>{LANG.common.cancel}</Button>
              <Button type="submit" disabled={mutation.isPending || unchanged}>
                {mutation.isPending ? LANG.common.updating : LANG.plans.updatePlan}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── Cancel Plan Confirmation ──────────────────────────────────────── */
interface CancelModalProps { pkg: AdminPackage; onClose: () => void; }

function CancelPackageModal({ pkg, onClose }: CancelModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => adminApi.cancelPackage(pkg.packageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-packages"] });
      toast({ title: LANG.toast.planCancelled });
      onClose();
    },
    onError: (err: Error) => {
      toast({ title: LANG.toast.planCancelBlocked, description: err.message, variant: "destructive" });
      onClose();
    },
  });

  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{LANG.plans.cancelConfirmTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {LANG.plans.cancelConfirmDescription}
            <span className="block mt-2 text-foreground font-medium">
              {pkg.userName} — {formatCredits(Number(pkg.principalAmount))}
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>{LANG.plans.keepPlan}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={mutation.isPending}
            onClick={(e) => { e.preventDefault(); mutation.mutate(); }}
          >
            {mutation.isPending ? LANG.common.cancelling : LANG.plans.yesCancelPlan}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AdminPlanCard({
  pkg,
  badgeStatus,
  daysBetweenCycles,
  lockPending,
  onLedger,
  onEdit,
  onStop,
  onToggleLock,
  onCancel,
}: {
  pkg: AdminPackage;
  badgeStatus: "active" | "completed" | "inactive" | "rejected";
  daysBetweenCycles: number;
  lockPending: boolean;
  onLedger: () => void;
  onEdit: () => void;
  onStop: () => void;
  onToggleLock: () => void;
  onCancel: () => void;
}) {
  const planCycles = pkg.totalCycles ?? pkg.durationMonths ?? 1;
  const progress = Math.min(100, (pkg.cyclesCompleted / planCycles) * 100);
  const nextDate = resolveNextCycleDate(pkg);

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm transition-all duration-300 hover:border-accent/30 hover:shadow-md animate-fade-in">
      <div className="p-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-medium text-muted-foreground">{pkg.userName}</p>
          <StatusBadge className="shrink-0" status={badgeStatus}>{planStatusLabel(pkg.status)}</StatusBadge>
        </div>
        <p className="mt-2 text-[1.65rem] font-semibold leading-none tracking-tight tabular-nums">
          {formatCredits(Number(pkg.principalAmount))}
        </p>

        <p className="mt-3 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
          <span className="truncate font-medium text-foreground">{planLabel(pkg.roiPercentage, pkg.planType)}</span>
          <span className="text-border">·</span>
          <span className="shrink-0 tabular-nums">{pkg.cyclesCompleted}/{planCycles}</span>
          <span className="text-border">·</span>
          <span className="shrink-0">{pkg.status === "ACTIVE" ? `${LANG.plans.next} ${formatCycleDate(nextDate)}` : LANG.common.noData}</span>
        </p>

        <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-gradient-accent transition-all" style={{ width: `${progress}%` }} />
        </div>

        {pkg.stoppedAt && (
          <p className="mt-3 text-xs leading-snug text-muted-foreground">
            {LANG.admin.stoppedAt}: {pkg.stopReason ?? planStatusLabel("STOPPED")}
            {" · "}
            {formatCycleDate(pkg.stoppedAt)}
          </p>
        )}
      </div>

      <Collapsible>
        <div className="flex items-center justify-between border-t border-border/60 px-2">
          <CollapsibleTrigger className="group/details flex items-center gap-1 px-2 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
            {LANG.plans.details}
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-data-[state=open]/details:rotate-180" />
          </CollapsibleTrigger>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
                aria-label={LANG.brand.menuAria}
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={onLedger}>
                <BookOpen className="mr-2 h-4 w-4" />
                {LANG.plans.viewLedger}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={pkg.cyclesCompleted > 0}
                title={pkg.cyclesCompleted > 0 ? LANG.plans.cannotEditTooltip : LANG.plans.editDateTooltip}
                onSelect={onEdit}
              >
                <Calendar className="mr-2 h-4 w-4" />
                {LANG.plans.editDate}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={pkg.status !== "ACTIVE"} onSelect={onStop}>
                <Octagon className="mr-2 h-4 w-4" />
                {LANG.admin.stopPlan}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={lockPending} onSelect={onToggleLock}>
                {pkg.redemptionLocked ? <Unlock className="mr-2 h-4 w-4" /> : <Lock className="mr-2 h-4 w-4" />}
                {pkg.redemptionLocked ? LANG.plans.unlockRedemption : LANG.plans.lockRedemption}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={pkg.status !== "ACTIVE"}
                title={pkg.status !== "ACTIVE" ? LANG.plans.onlyActiveCancelTooltip : LANG.plans.cancelPlanTooltip}
                className="text-destructive focus:text-destructive"
                onSelect={onCancel}
              >
                <XCircle className="mr-2 h-4 w-4" />
                {LANG.plans.cancelPlan}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <CollapsibleContent>
          <div className="space-y-3 border-t border-border/50 bg-muted/30 px-4 py-3">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="text-muted-foreground">{LANG.plans.businessAddedBy}</span>
              <span className="text-right font-medium">
                {pkg.businessAddedBy ? (pkg.businessAddedByLabel || LANG.admin.legacyContributor) : LANG.common.noData}
              </span>
            </div>
            {!pkg.businessAddedBy && <SetContributorControl pkg={pkg} />}

            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="text-muted-foreground">{LANG.plans.chequeNumber}</span>
              <span className="text-right font-medium">{pkg.chequeNumber || LANG.common.noData}</span>
            </div>
            {!pkg.chequeNumber && <SetChequeNumberControl pkg={pkg} />}

            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="text-muted-foreground">{LANG.plans.assignedDate}</span>
              <span className="text-right font-medium">{formatCycleDate(pkg.assignedAt || pkg.assignedDate)}</span>
            </div>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="text-muted-foreground">{LANG.plans.redemptionStatus}</span>
              <span className={pkg.redemptionLocked ? "font-medium text-destructive" : "font-medium text-success"}>
                {pkg.redemptionLocked ? LANG.plans.redemptionLocked : LANG.plans.redemptionAllowed}
              </span>
            </div>
            <PlanCycleDetails pkg={pkg} daysBetweenCycles={daysBetweenCycles} embedded />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </article>
  );
}

/* ── Filters ─────────────────────────────────────────────────────────── */
const filterDefaults = { userId: "", status: "", roiPercentage: "", contributor: "", from: "", to: "" };

/** User IDs are stored as ta1234, or TA- plus 7 digits. Accept either typed form. */
function userIdQuery(query: string): string {
  const match = query.trim().match(/^ta-?(\d+)$/i);
  if (!match) return "";
  const digits = match[1];
  return (digits.length === 7 ? `TA-${digits}` : `ta${digits}`).toLowerCase();
}

function matchesUserSearch(pkg: AdminPackage, query: string): boolean {
  const raw = query.trim().toLowerCase();
  if (!raw) return true;
  const username = (pkg.username ?? "").toLowerCase();
  const name = pkg.userName.toLowerCase();
  if (pkg.userId.toLowerCase() === raw || username.includes(raw) || name.includes(raw)) return true;
  const normalized = userIdQuery(query);
  return Boolean(normalized && normalized !== raw && username.includes(normalized));
}

export default function AdminPackages() {
  const planCatalog = usePlanCatalog();
  const filterFields: FilterField[] = useMemo(() => [
    { key: "userId", label: LANG.filter.userSearch, type: "search", placeholder: LANG.filter.userSearchPlaceholder },
    {
      key: "status", label: LANG.common.status, type: "select", placeholder: LANG.common.all,
      options: [...FILTER_OPTIONS.planStatusWithClosed],
    },
    {
      key: "roiPercentage", label: LANG.plans.planTypeLabel, type: "select", placeholder: LANG.common.all,
      options: planFilterOptions(),
    },
    {
      key: "contributor", label: LANG.admin.contributorFilter, type: "select", placeholder: LANG.admin.allContributors,
      options: [
        ...BUSINESS_CONTRIBUTORS.map((contributor) => ({ value: contributor.id, label: contributor.label })),
        { value: LEGACY_CONTRIBUTOR, label: LEGACY_CONTRIBUTOR_LABEL },
      ],
    },
    { key: "from", label: LANG.filter.fromDate, type: "date", placeholder: LANG.filter.startDate },
    { key: "to", label: LANG.filter.toDate, type: "date", placeholder: LANG.filter.endDate },
  ], [planCatalog.data]);
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { filters, setFilters, resetFilters, hasActiveFilters } = useUrlFilters(filterDefaults);
  const [editTarget, setEditTarget] = useState<AdminPackage | null>(null);
  const [stopTarget, setStopTarget] = useState<AdminPackage | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AdminPackage | null>(null);
  const [lockUpdatingId, setLockUpdatingId] = useState<string | null>(null);

  const lockMutation = useMutation({
    mutationFn: ({ id, redemptionLocked }: { id: string; redemptionLocked: boolean }) =>
      adminApi.updatePackage(id, { redemptionLocked }),
    onMutate: ({ id }) => setLockUpdatingId(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-packages"] });
      toast({ title: LANG.plans.redemptionLockUpdated });
    },
    onError: (err: Error) => {
      toast({ title: LANG.plans.redemptionLockFailed, description: err.message, variant: "destructive" });
    },
    onSettled: () => setLockUpdatingId(null),
  });

  const { data: pkgs, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-packages", filters],
    queryFn: () => adminApi.packages({
      userId: filters.userId || undefined,
      status: filters.status || undefined,
      roiPercentage: roiPercentageForFilter(filters.roiPercentage),
      from: filters.from || undefined,
      to: filters.to || undefined,
    }),
  });

  const { data: settings = [] } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: adminApi.settings,
  });

  const daysBetweenCycles = Number(
    settings.find((s) => s.key === "daysBetweenCycles")?.value
      ?? settings.find((s) => s.key === "roiCycleDays")?.value
      ?? DEFAULT_DAYS_BETWEEN_CYCLES,
  );

  const filtered = (pkgs ?? []).filter(p => {
    if (filters.userId && !matchesUserSearch(p, filters.userId)) return false;
    if (filters.status && p.status !== filters.status) return false;
    if (filters.roiPercentage && !matchesPlanFilter(p.roiPercentage, p.planType, filters.roiPercentage)) return false;
    if (filters.contributor === LEGACY_CONTRIBUTOR && p.businessAddedBy) return false;
    if (filters.contributor && filters.contributor !== LEGACY_CONTRIBUTOR && p.businessAddedBy !== filters.contributor) return false;
    const assignedDay = String(p.assignedDate ?? "").slice(0, 10);
    if (filters.from && assignedDay < filters.from) return false;
    if (filters.to && assignedDay > filters.to) return false;
    return true;
  });

  const statusMap: Record<string, "active" | "completed" | "inactive" | "rejected"> = {
    ACTIVE: "active", MATURED: "completed", CLOSED: "inactive", STOPPED: "rejected",
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="sticky top-0 z-30 -mx-4 px-4 py-3 bg-background/85 backdrop-blur-xl border-b border-border/60 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{LANG.plans.adminTitle}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {filters.userId ? LANG.plans.filteredByUser : LANG.plans.allAssigned}
            </p>
          </div>
          {filters.userId && (
            <Button variant="outline" size="sm" onClick={() => setFilters({ userId: "" })}>
              {LANG.common.showAll}
            </Button>
          )}
        </div>

        <FilterBar
          fields={filterFields}
          values={filters}
          onChange={(k, v) => setFilters({ [k]: v })}
          onReset={resetFilters}
          hasActive={hasActiveFilters}
        />

        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <p className="text-sm text-destructive">
              {error instanceof Error ? error.message : LANG.common.error}
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              {LANG.common.retry}
            </Button>
          </div>
        ) : !filtered.length ? (
          <p className="text-center text-muted-foreground py-12">{LANG.plans.noneFound}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((pkg) => (
              <AdminPlanCard
                key={pkg.packageId}
                pkg={pkg}
                badgeStatus={statusMap[pkg.status] || "inactive"}
                daysBetweenCycles={daysBetweenCycles}
                lockPending={lockUpdatingId === pkg.packageId}
                onLedger={() => navigate(`/wallet/ledger?userId=${pkg.userId}`)}
                onEdit={() => setEditTarget(pkg)}
                onStop={() => setStopTarget(pkg)}
                onToggleLock={() => lockMutation.mutate({ id: pkg.packageId, redemptionLocked: !pkg.redemptionLocked })}
                onCancel={() => setCancelTarget(pkg)}
              />
            ))}
          </div>
        )}
        {editTarget && (
          <EditPlanModal pkg={editTarget} onClose={() => setEditTarget(null)} onSuccess={() => setEditTarget(null)} />
        )}
        {stopTarget && (
          <StopPlanModal pkg={stopTarget} onClose={() => setStopTarget(null)} onSuccess={() => setStopTarget(null)} />
        )}
        {cancelTarget && (
          <CancelPackageModal pkg={cancelTarget} onClose={() => setCancelTarget(null)} />
        )}
      </div>
    </AdminLayout>
  );
}
