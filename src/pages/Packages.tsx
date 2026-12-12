import { UserLayout } from "@/components/UserLayout";
import { StatusBadge } from "@/components/StatusBadge";
import { FilterBar, type FilterField } from "@/components/FilterBar";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { PageHeader } from "@/components/ui/page-header";
import { GradientCard } from "@/components/ui/gradient-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Package as PackageIcon, Lock, ChevronDown } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { packages as packagesApi, type Package } from "@/lib/api";
import { formatCredits } from "@/lib/format";
import { LANG, FILTER_OPTIONS, planStatusLabel } from "@/lib/language";
import { PlanCycleDetails } from "@/components/PlanCycleDetails";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatCycleDate, resolveNextCycleDate } from "@/lib/cycle-schedule";
import { matchesPlanFilter, planFilterOptions, planLabel, roiPercentageForFilter } from "@/lib/plan-options";
import { usePlanCatalog } from "@/hooks/usePlanCatalog";
import { useMemo } from "react";

const STATUS_MAP: Record<string, "active" | "completed" | "inactive"> = {
  ACTIVE: "active", MATURED: "completed", CLOSED: "inactive",
};

function PlanCard({ pkg }: { pkg: Package }) {
  const planCycles = pkg.totalCycles ?? pkg.durationMonths ?? 1;
  const remainingCycles = Math.max(0, planCycles - pkg.cyclesCompleted);
  const remainingBalance = remainingCycles * Number(pkg.roiCycleAmount);
  const progress = Math.min(100, (pkg.cyclesCompleted / planCycles) * 100);
  const nextDate = resolveNextCycleDate(pkg);
  const legacyLabel = [pkg.legacyUserCode, pkg.legacyPkgCnt != null ? `pkg ${pkg.legacyPkgCnt}` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="relative overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card transition-all hover:border-accent/30 hover:shadow-elevated animate-slide-up-fade">
      <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-accent" />
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{LANG.plans.contribution}</p>
          <StatusBadge className="shrink-0" status={STATUS_MAP[pkg.status] || "inactive"}>{planStatusLabel(pkg.status)}</StatusBadge>
        </div>
        <p className="mt-1.5 text-[1.65rem] font-semibold leading-none tracking-tight tabular-nums">
          {formatCredits(Number(pkg.principalAmount))}
        </p>
        <p className="mt-2 truncate text-sm font-medium text-accent">
          {planLabel(Number(pkg.roiPercentage), pkg.planType)}
        </p>

        {pkg.redemptionLocked && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-[11px] font-medium text-warning">
            <Lock className="h-3 w-3" />
            {LANG.redemption.statusLocked}
          </p>
        )}

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">{LANG.plans.cyclesCompleted}</span>
            <span className="font-medium tabular-nums">
              {pkg.cyclesCompleted}
              <span className="text-muted-foreground">/{planCycles}</span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-gradient-accent transition-all duration-700" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/70">
          <div className="bg-muted/40 px-3 py-2.5">
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{LANG.plans.monthlyBenefit}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatCredits(Number(pkg.roiCycleAmount))}</p>
          </div>
          <div className="bg-muted/40 px-3 py-2.5">
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{LANG.plans.nextCycleDate}</p>
            <p className="mt-0.5 text-sm font-semibold">
              {pkg.status === "ACTIVE" ? formatCycleDate(nextDate) : LANG.common.noData}
            </p>
          </div>
        </div>

        <Collapsible>
          <CollapsibleTrigger className="group/details mt-3 flex w-full items-center justify-between rounded-lg px-1 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
            <span>{LANG.plans.details}</span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-data-[state=open]/details:rotate-180" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-1 space-y-3 rounded-xl bg-muted/30 px-3 py-3">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="text-muted-foreground">{LANG.plans.remainingBalance}</span>
                <span className="font-semibold tabular-nums">{formatCredits(remainingBalance)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="text-muted-foreground">{LANG.plans.assigned}</span>
                <span className="font-medium">{formatCycleDate(pkg.startDate)}</span>
              </div>
              {legacyLabel && (
                <p className="truncate text-[11px] text-muted-foreground">{legacyLabel}</p>
              )}
              <PlanCycleDetails pkg={pkg} embedded />
            </div>
          </CollapsibleContent>
        </Collapsible>
      </div>
    </article>
  );
}

const filterDefaults = { status: "", roiPercentage: "" };

export default function Packages() {
  const planCatalog = usePlanCatalog();
  const filterFields: FilterField[] = useMemo(() => [
    {
      key: "status", label: LANG.common.status, type: "select", placeholder: LANG.common.all,
      options: [...FILTER_OPTIONS.planStatus],
    },
    {
      key: "roiPercentage", label: LANG.plans.planTypeLabel, type: "select", placeholder: LANG.common.all,
      options: planFilterOptions(),
    },
  ], [planCatalog.data]);
  const { filters, setFilters, resetFilters, hasActiveFilters } = useUrlFilters(filterDefaults);

  const { data: pkgs, isLoading } = useQuery({
    queryKey: ["packages", filters],
    queryFn: () => packagesApi.list({
      status: filters.status || undefined,
      roiPercentage: roiPercentageForFilter(filters.roiPercentage),
    }),
  });

  const filtered = (pkgs ?? []).filter(p => {
    if (filters.status && p.status !== filters.status) return false;
    if (filters.roiPercentage && !matchesPlanFilter(Number(p.roiPercentage), p.planType, filters.roiPercentage)) return false;
    return true;
  });

  const totalContribution = filtered.reduce((s, p) => s + Number(p.principalAmount), 0);
  const activeCount = filtered.filter(p => p.status === "ACTIVE").length;

  return (
    <UserLayout>
      <div className="space-y-6">
        <PageHeader
          icon={<PackageIcon className="h-5 w-5" />}
          title={LANG.plans.myPlans}
          subtitle={LANG.plans.assignedByAdmin}
        />

        <GradientCard variant="hero" className="animate-slide-up-fade">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-widest opacity-80 font-semibold">{LANG.dashboard.totalContribution}</p>
              <p className="text-2xl font-bold mt-1 tabular-nums">{formatCredits(totalContribution)}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-widest opacity-80 font-semibold">{LANG.dashboard.activePlans}</p>
              <p className="text-2xl font-bold mt-1 tabular-nums">{activeCount}</p>
            </div>
          </div>
        </GradientCard>

        {planCatalog.isError && (
          <p className="text-sm text-destructive">{planCatalog.error.message}</p>
        )}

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
        ) : !filtered.length ? (
          <EmptyState icon={PackageIcon} title={LANG.plans.noneFound} description={LANG.plans.noneDescription} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((pkg) => (
              <PlanCard key={pkg.id} pkg={pkg} />
            ))}
          </div>
        )}
      </div>
    </UserLayout>
  );
}
