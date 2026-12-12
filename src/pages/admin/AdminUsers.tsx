import { AdminLayout } from "@/components/AdminLayout";
import { AutoPayModeBadge } from "@/components/AutoPayModeBadge";
import { FilterBar, type FilterField } from "@/components/FilterBar";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { Eye, Plus, BookOpen, Landmark, Check, X, ExternalLink, FileText, FlaskConical, Loader2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from "@tanstack/react-query";
import { admin as adminApi, bankVerificationStatusLabel, normalizeBankVerificationStatus, resolveUploadUrl } from "@/lib/api";
import { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/StatusBadge";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { formatCredits, formatIndianNumber, amountInIndianWords, parseAmountInput } from "@/lib/format";
import { LANG, FILTER_OPTIONS, autoPayModeLabel, roleLabel, accountTypeDisplay, userAccountStatusLabel } from "@/lib/language";
import { BUSINESS_CONTRIBUTORS } from "@/lib/business-contributors";
import { DEFAULT_PLAN_TYPE, getPlanCatalog, type AdminPlanOption } from "@/lib/plan-options";
import { usePlanCatalog } from "@/hooks/usePlanCatalog";

const AUTO_PAY_MODES = ["NONE", "HALF", "FULL"] as const;
type AutoPayModeValue = (typeof AUTO_PAY_MODES)[number];

const filterDefaults = { search: "", role: "", autoPayMode: "", status: "" };

const filterFields: FilterField[] = [
  { key: "search", label: LANG.common.search, type: "search", placeholder: "Name, email or TA ID..." },
  {
    key: "role", label: LANG.common.role, type: "select", placeholder: LANG.filter.allRoles,
    options: [...FILTER_OPTIONS.userRole],
  },
  {
    key: "autoPayMode", label: LANG.filter.autoRedemption, type: "select", placeholder: LANG.filter.allModes,
    options: [...FILTER_OPTIONS.autoPayMode],
  },
  {
    key: "status", label: LANG.common.status, type: "select", placeholder: LANG.common.all,
    options: [...FILTER_OPTIONS.userAccountStatus],
  },
];


function formatAdminUserLabel(user: { username?: string | null; name: string }) {
  if (user.username) return `${user.name} (${user.username})`;
  return user.name;
}

function isPdfSource(nameOrUrl: string): boolean {
  return nameOrUrl.toLowerCase().endsWith(".pdf");
}

function BankDocumentPreview({ label, url }: { label: string; url: string }) {
  const isPdf = isPdfSource(url);

  return (
    <div className="rounded-xl border border-border/60 bg-muted/30 overflow-hidden">
      <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-border/40">
        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">{label}</p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] font-semibold text-accent inline-flex items-center gap-1 hover:underline"
        >
          {LANG.common.view} <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      {isPdf ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center justify-center gap-2 p-6 hover:bg-muted/50 transition-colors"
        >
          <FileText className="h-10 w-10 text-accent" />
          <span className="text-xs font-medium text-muted-foreground">{LANG.common.openPdf}</span>
        </a>
      ) : (
        <a href={url} target="_blank" rel="noopener noreferrer" className="block">
          <img src={url} alt={LANG.common.documentAlt(label)} className="w-full max-h-48 object-contain bg-background" />
        </a>
      )}
    </div>
  );
}

function VerifyBankDetailsModal({
  open,
  onOpenChange,
  userId,
  userName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  userName: string;
}) {
  const queryClient = useQueryClient();
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectForm, setShowRejectForm] = useState(false);

  const { data: bankDetails, isLoading, isError } = useQuery({
    queryKey: ["admin-user-bank-details", userId],
    queryFn: () => adminApi.userBankDetails(userId),
    enabled: open && Boolean(userId),
  });

  const verifyMutation = useMutation({
    mutationFn: (payload: { status: "VERIFIED" | "REJECTED"; rejectionReason?: string }) =>
      adminApi.verifyUserBankDetails(userId, payload),
    onSuccess: (_, variables) => {
      toast({
        title: variables.status === "VERIFIED" ? LANG.toast.bankVerified : LANG.toast.bankRejected,
      });
      queryClient.invalidateQueries({ queryKey: ["admin-user-bank-details", userId] });
      setShowRejectForm(false);
      setRejectReason("");
    },
    onError: (err: Error) => {
      toast({ title: LANG.toast.actionFailed, description: err.message, variant: "destructive" });
    },
  });

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setShowRejectForm(false);
      setRejectReason("");
    }
    onOpenChange(next);
  };

  const status = normalizeBankVerificationStatus(bankDetails?.verificationStatus);
  const statusVariant =
    status === "verified" ? "approved" : status === "rejected" ? "rejected" : "pending";

  const aadharUrl = resolveUploadUrl(bankDetails?.aadharDocumentUrl);
  const panUrl = resolveUploadUrl(bankDetails?.panDocumentUrl);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{LANG.admin.verifyBankDetails}</DialogTitle>
          <DialogDescription>{LANG.admin.verifyBankFor(userName)}</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex justify-center py-10">
            <div className="h-8 w-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : isError ? (
          <p className="text-sm text-destructive py-6 text-center">{LANG.admin.bankLoadFailed}</p>
        ) : !bankDetails ? (
          <p className="text-sm text-muted-foreground py-6 text-center">{LANG.admin.noBankSubmitted}</p>
        ) : (
          <div className="space-y-4 py-1">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{LANG.admin.verificationStatus}</p>
              <StatusBadge status={statusVariant}>{bankVerificationStatusLabel(status)}</StatusBadge>
            </div>

            {status === "rejected" && bankDetails.rejectionReason && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-destructive">{LANG.bank.rejectionReason}</p>
                <p className="text-sm mt-1">{bankDetails.rejectionReason}</p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2 rounded-lg border border-border/70 bg-muted/30 p-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{LANG.admin.accountHolder}</p>
                <p className="text-sm font-medium mt-1">{bankDetails.accountHolderName}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{LANG.admin.bankName}</p>
                <p className="text-sm font-medium mt-1">{bankDetails.bankName}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{LANG.admin.accountNumber}</p>
                <p className="text-sm font-medium mt-1 font-mono">{bankDetails.accountNumber}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{LANG.admin.ifscCode}</p>
                <p className="text-sm font-medium mt-1 font-mono">{bankDetails.ifscCode}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{LANG.admin.accountType}</p>
                <p className="text-sm font-medium mt-1 capitalize">{accountTypeDisplay(bankDetails.accountType ?? "saving")}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{LANG.admin.aadharNumber}</p>
                <p className="text-sm font-medium mt-1">{bankDetails.aadharNumber || LANG.common.noData}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{LANG.admin.panNumber}</p>
                <p className="text-sm font-medium mt-1">{bankDetails.panNumber || LANG.common.noData}</p>
              </div>
            </div>

            {(aadharUrl || panUrl) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {aadharUrl && <BankDocumentPreview label={LANG.admin.aadharDocument} url={aadharUrl} />}
                {panUrl && <BankDocumentPreview label={LANG.admin.panDocument} url={panUrl} />}
              </div>
            )}

            {showRejectForm && (
              <div className="space-y-2">
                <Label htmlFor="reject-reason">{LANG.bank.rejectionReason}</Label>
                <Textarea
                  id="reject-reason"
                  placeholder={LANG.admin.rejectReasonPlaceholder}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={3}
                />
              </div>
            )}
          </div>
        )}

        {bankDetails && status === "pending" && (
          <DialogFooter className="gap-2 sm:gap-0">
            {showRejectForm ? (
              <>
                <Button variant="outline" onClick={() => setShowRejectForm(false)} disabled={verifyMutation.isPending}>
                  {LANG.common.cancel}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() =>
                    verifyMutation.mutate({ status: "REJECTED", rejectionReason: rejectReason.trim() })
                  }
                  disabled={!rejectReason.trim() || verifyMutation.isPending}
                >
                  {verifyMutation.isPending ? LANG.common.rejecting : LANG.common.confirmReject}
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => handleOpenChange(false)}>
                  {LANG.common.close}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => setShowRejectForm(true)}
                  disabled={verifyMutation.isPending}
                >
                  <X className="h-3.5 w-3.5 mr-1" /> {LANG.common.reject}
                </Button>
                <Button
                  onClick={() => verifyMutation.mutate({ status: "VERIFIED" })}
                  disabled={verifyMutation.isPending}
                >
                  <Check className="h-3.5 w-3.5 mr-1" />
                  {verifyMutation.isPending ? LANG.common.verifying : LANG.common.verify}
                </Button>
              </>
            )}
          </DialogFooter>
        )}

        {bankDetails && status !== "pending" && (
          <DialogFooter>
            <Button variant="outline" onClick={() => handleOpenChange(false)}>{LANG.common.close}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

function UserStatusToggle({
  userId,
  userName,
  status,
  disabled,
}: {
  userId: string;
  userName: string;
  status: "ACTIVE" | "INACTIVE";
  disabled?: boolean;
}) {
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const isActive = status === "ACTIVE";

  const mutation = useMutation({
    mutationFn: (nextStatus: "ACTIVE" | "INACTIVE") =>
      adminApi.updateUserStatus(userId, { status: nextStatus }),
    onSuccess: () => {
      toast({ title: LANG.toast.userStatusUpdated });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-packages"] });
      setConfirmOpen(false);
    },
    onError: (err: Error) => {
      toast({ title: LANG.toast.userStatusFailed, description: err.message, variant: "destructive" });
    },
  });

  const handleClick = () => {
    if (disabled || mutation.isPending) return;
    if (isActive) {
      setConfirmOpen(true);
    } else {
      mutation.mutate("ACTIVE");
    }
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={cn(
          "h-7 min-w-[76px] px-2.5 text-xs font-semibold border",
          isActive
            ? "bg-success/10 text-success border-success/30 hover:bg-success/20 hover:text-success"
            : "bg-muted/60 text-muted-foreground border-border hover:bg-muted hover:text-foreground",
          disabled && "opacity-60 cursor-not-allowed",
        )}
        disabled={disabled || mutation.isPending}
        onClick={handleClick}
        title={disabled ? LANG.admin.cannotChangeOwnStatus : LANG.admin.toggleUserStatus(userName)}
      >
        {mutation.isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          userAccountStatusLabel(status)
        )}
      </Button>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{LANG.admin.changeStatusTitle}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>{LANG.admin.changeStatusFor(userName)}</p>
                <p className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-foreground">
                  {LANG.admin.inactiveConfirm}
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutation.isPending}>{LANG.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={mutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                mutation.mutate("INACTIVE");
              }}
            >
              {mutation.isPending ? LANG.common.updating : LANG.admin.confirmInactive}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function AssignPlanForm({
  pkgAmount,
  onAmountChange,
  planType,
  plans,
  plansError,
  onPlanChange,
  businessAddedBy,
  onBusinessAddedByChange,
  chequeNumber,
  onChequeNumberChange,
  redemptionLocked,
  onRedemptionLockedChange,
}: {
  pkgAmount: string;
  onAmountChange: (value: string) => void;
  planType: string;
  plans: AdminPlanOption[];
  plansError?: string;
  onPlanChange: (value: string) => void;
  businessAddedBy: string;
  onBusinessAddedByChange: (value: string) => void;
  chequeNumber: string;
  onChequeNumberChange: (value: string) => void;
  redemptionLocked: boolean;
  onRedemptionLockedChange: (value: boolean) => void;
}) {
  const parsedAmount = useMemo(() => parseAmountInput(pkgAmount), [pkgAmount]);
  const formattedAmount = parsedAmount != null ? formatIndianNumber(parsedAmount) : "";
  const wordsAmount = parsedAmount != null ? amountInIndianWords(parsedAmount) : "";
  const selectedPlan = plans.find((opt) => opt.planType === planType);
  const selectedPlanName = selectedPlan?.label ?? "";
  const showSummary = parsedAmount != null && parsedAmount > 0;

  return (
    <div className="space-y-4 py-2">
      <div className="space-y-2">
        <Label htmlFor="assign-amount">{LANG.plans.contributionAmount}</Label>
        <Input
          id="assign-amount"
          type="number"
          min={0}
          placeholder={LANG.plans.contributionPlaceholder}
          value={pkgAmount}
          onChange={(e) => onAmountChange(e.target.value)}
          className="tabular-nums"
        />
        {showSummary && (
          <div className="space-y-0.5 pt-0.5">
            <p className="text-xs text-muted-foreground">
              {LANG.plans.formattedAs}:{" "}
              <span className="font-semibold tabular-nums text-foreground">{formattedAmount}</span>
            </p>
            <p className="text-sm font-semibold text-accent">{wordsAmount}</p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="assign-contributor">{LANG.plans.businessAddedBy}</Label>
        <Select value={businessAddedBy || undefined} onValueChange={onBusinessAddedByChange}>
          <SelectTrigger id="assign-contributor" className="w-full">
            <SelectValue placeholder={LANG.plans.selectContributor} />
          </SelectTrigger>
          <SelectContent className="z-[80]">
            {BUSINESS_CONTRIBUTORS.map((contributor) => (
              <SelectItem key={contributor.id} value={contributor.id}>
                {contributor.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="assign-cheque">{LANG.plans.chequeNumber}</Label>
        <Input
          id="assign-cheque"
          type="text"
          inputMode="text"
          autoComplete="off"
          maxLength={32}
          placeholder={LANG.plans.chequeNumberPlaceholder}
          value={chequeNumber}
          onChange={(e) => onChequeNumberChange(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label>{LANG.plans.planTypeLabel}</Label>
        {plansError && <p className="text-sm text-destructive">{plansError}</p>}
        <Select value={planType} onValueChange={onPlanChange} disabled={plans.length === 0}>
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
        <Label>{LANG.plans.redemptionPermission}</Label>
        <RadioGroup
          value={redemptionLocked ? "locked" : "allowed"}
          onValueChange={(value) => onRedemptionLockedChange(value === "locked")}
          className="flex gap-6 pt-1"
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem value="allowed" id="redemption-allowed" />
            <Label htmlFor="redemption-allowed" className="font-normal cursor-pointer">
              {LANG.plans.redemptionAllowed}
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="locked" id="redemption-locked" />
            <Label htmlFor="redemption-locked" className="font-normal cursor-pointer">
              {LANG.plans.redemptionLocked}
            </Label>
          </div>
        </RadioGroup>
        {redemptionLocked && (
          <p className="text-xs text-muted-foreground">{LANG.plans.redemptionLockedHint}</p>
        )}
      </div>

      {showSummary && (
        <div className="rounded-xl border border-border/70 bg-gradient-to-br from-muted/40 to-muted/20 p-4 shadow-sm space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {LANG.plans.planSummary}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {LANG.plans.contributionAmount}
              </p>
              <p className="text-lg font-bold tabular-nums">{formattedAmount}</p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {LANG.plans.amountInWords}
              </p>
              <p className="text-base font-semibold text-accent leading-snug">{wordsAmount}</p>
            </div>
          </div>
          <div className="pt-2 border-t border-border/50 space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {LANG.plans.selectedPlan}
            </p>
            <p className="text-sm font-semibold">
              {selectedPlanName || (
                <span className="text-muted-foreground font-normal">{LANG.plans.selectPlanToPreview}</span>
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminUsers() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const { filters, setFilters, resetFilters, hasActiveFilters } = useUrlFilters(filterDefaults);

  const PAGE_SIZE = 20;
  const {
    data: usersPages,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["admin-users", filters],
    queryFn: ({ pageParam = 1 }) => adminApi.usersPaginated({
      search: filters.search || undefined,
      role: filters.role || undefined,
      autoPayMode: filters.autoPayMode || undefined,
      status: filters.status ? filters.status.toLowerCase() : undefined,
      page: pageParam as number,
      limit: PAGE_SIZE,
    }),
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const loaded = last.page * last.limit;
      return loaded < last.total ? last.page + 1 : undefined;
    },
  });
  const users = useMemo(
    () => (usersPages?.pages ?? []).flatMap((p) => p.data),
    [usersPages],
  );

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) fetchNextPage();
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);


  const [autopayUpdatingUserId, setAutopayUpdatingUserId] = useState<string | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [bankVerifyOpen, setBankVerifyOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedUserName, setSelectedUserName] = useState("");
  const [pkgAmount, setPkgAmount] = useState("");
  const [businessAddedBy, setBusinessAddedBy] = useState("");
  const [chequeNumber, setChequeNumber] = useState("");
  const [redemptionLocked, setRedemptionLocked] = useState(false);
  const [selectedUserAutoPay, setSelectedUserAutoPay] = useState<AutoPayModeValue>("NONE");

  const planCatalog = usePlanCatalog();
  const plans = planCatalog.data ?? getPlanCatalog();
  const [planType, setPlanType] = useState(DEFAULT_PLAN_TYPE);

  const selectedAssignPlan = plans.find((opt) => opt.planType === planType);

  const handlePreviewSchedule = () => {
    if (!pkgAmount || !selectedAssignPlan) return;
    const params = new URLSearchParams({
      principal: pkgAmount,
      roi: String(selectedAssignPlan.roiPercentage),
      autoPay: selectedUserAutoPay,
      userName: selectedUserName,
      from: "assign",
    });
    params.set("planType", selectedAssignPlan.planType);
    setAssignOpen(false);
    navigate(`/admin/simulator?${params.toString()}`);
  };

  const assignMutation = useMutation({
    mutationFn: () =>
      adminApi.assignPackage({
        userId: selectedUserId,
        principalAmount: Number(pkgAmount),
        roiPercentage: selectedAssignPlan!.roiPercentage,
        planType: selectedAssignPlan!.planType,
        businessAddedBy,
        chequeNumber: chequeNumber.trim(),
        redemptionLocked,
      }),
    onSuccess: () => {
      toast({ title: LANG.toast.planAssigned });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-packages"] });
      setAssignOpen(false);
      setPkgAmount("");
      setPlanType(DEFAULT_PLAN_TYPE);
      setBusinessAddedBy("");
      setChequeNumber("");
      setRedemptionLocked(false);
    },
    onError: (err: Error) => {
      toast({ title: LANG.toast.planAssignFailed, description: err.message, variant: "destructive" });
    },
  });

  const autopayMutation = useMutation({
    mutationFn: ({ userId, autoPayMode }: { userId: string; autoPayMode: AutoPayModeValue }) =>
      adminApi.configureAutopay(userId, { autoPayMode }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      setAutopayUpdatingUserId(null);
      toast({ title: LANG.toast.autoRedemptionUpdated });
    },
    onError: (err: Error) => {
      setAutopayUpdatingUserId(null);
      toast({ title: LANG.toast.autoRedemptionFailed, description: err.message, variant: "destructive" });
    },
  });

  const handleAutopayChange = (userId: string, autoPayMode: AutoPayModeValue) => {
    setAutopayUpdatingUserId(userId);
    autopayMutation.mutate({ userId, autoPayMode });
  };

  const openAssignModal = (userId: string, userName: string, autoPayMode?: string) => {
    setSelectedUserId(userId);
    setSelectedUserName(userName);
    setSelectedUserAutoPay((autoPayMode as AutoPayModeValue) ?? "NONE");
    setPkgAmount("");
    setPlanType(DEFAULT_PLAN_TYPE);
    setBusinessAddedBy("");
    setChequeNumber("");
    setRedemptionLocked(false);
    setAssignOpen(true);
  };

  const openBankVerifyModal = (userId: string, userName: string) => {
    setSelectedUserId(userId);
    setSelectedUserName(userName);
    setBankVerifyOpen(true);
  };

  const filtered = (users ?? []).filter(u => {
    if (filters.search) {
      const q = filters.search.toLowerCase().trim();
      const hay = `${u.name} ${u.email ?? ""} ${u.username ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.role && u.role !== filters.role) return false;
    if (filters.autoPayMode && (u.autoPayMode ?? "NONE") !== filters.autoPayMode) return false;
    if (filters.status && (u.status ?? "ACTIVE") !== filters.status) return false;
    return true;
  });


  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="sticky top-0 z-30 -mx-4 px-4 py-3 bg-background/85 backdrop-blur-xl border-b border-border/60">
          <h1 className="text-2xl font-bold">{LANG.admin.usersTitle}</h1>
          <p className="text-sm text-muted-foreground mt-1">{LANG.admin.usersSubtitle}</p>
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
        ) : (
          <>
            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {filtered.map((u) => {
                const userStatus = (u.status ?? "ACTIVE") as "ACTIVE" | "INACTIVE";
                const isInactive = userStatus === "INACTIVE";
                return (
                <div key={u.id} className="bg-card rounded-xl border border-border p-4">
                  <div className="flex items-start gap-3">
                    <UserStatusToggle
                      userId={u.id}
                      userName={u.name}
                      status={userStatus}
                      disabled={currentUser?.id === u.id}
                    />
                    <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{formatAdminUserLabel(u)}</p>
                        <p className="text-xs text-muted-foreground truncate">{u.email || LANG.common.noData}</p>
                      </div>
                      <span className="text-[10px] font-bold bg-accent/15 text-accent px-2 py-0.5 rounded-full shrink-0">{roleLabel(u.role)}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
                    <span className="text-xs text-muted-foreground">{LANG.common.availableBalance}</span>
                    <span className="text-sm font-semibold">{formatCredits(u.currentBalance)}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-muted-foreground">{LANG.common.totalRewards}</span>
                    <span className="text-sm font-semibold">{formatCredits(u.totalRewardsCredited ?? 0)}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-muted-foreground">{LANG.nav.plans}</span>
                    <span className="text-sm font-semibold">{u.totalPackages}</span>
                  </div>
                  <div className="mt-2 pt-2 border-t border-border">
                    <p className="text-xs text-muted-foreground mb-1.5">{LANG.admin.autoRedemptionMode}</p>
                    {currentUser?.id === u.id ? (
                      <AutoPayModeBadge mode={u.autoPayMode ?? "NONE"} />
                    ) : (
                      <Select
                        value={u.autoPayMode ?? "NONE"}
                        onValueChange={(v) => handleAutopayChange(u.id, v as AutoPayModeValue)}
                        disabled={autopayUpdatingUserId === u.id}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {AUTO_PAY_MODES.map((m) => (
                            <SelectItem key={m} value={m}>{autoPayModeLabel(m)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 mt-3 pt-3 border-t border-border">
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full justify-start text-xs"
                      disabled={isInactive}
                      onClick={() => openAssignModal(u.id, u.name, u.autoPayMode)}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> {LANG.admin.assignPlanAction}
                    </Button>
                    <Button size="sm" variant="outline" className="w-full justify-start text-xs" onClick={() => navigate(`/admin/packages?userId=${u.id}`)}>
                      <Eye className="h-3.5 w-3.5 mr-1" /> {LANG.admin.viewPlans}
                    </Button>
                    <Button size="sm" variant="outline" className="w-full justify-start text-xs" onClick={() => navigate(`/wallet/ledger?userId=${u.id}`)}>
                      <BookOpen className="h-3.5 w-3.5 mr-1" /> {LANG.plans.viewLedger}
                    </Button>
                    <Button size="sm" variant="outline" className="w-full justify-start text-xs" onClick={() => openBankVerifyModal(u.id, u.name)}>
                      <Landmark className="h-3.5 w-3.5 mr-1" /> {LANG.admin.verifyBankDetails}
                    </Button>
                  </div>
                </div>
              );
              })}
              {filtered.length === 0 && (
                <p className="text-center text-muted-foreground py-12">{LANG.admin.noUsers}</p>
              )}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block bg-card rounded-xl border border-border overflow-x-auto">
              <table className="w-full min-w-[1100px]">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left text-xs font-medium text-muted-foreground p-4 w-[100px]">{LANG.common.status}</th>
                    <th className="text-left text-xs font-medium text-muted-foreground p-4">{LANG.common.name}</th>
                    <th className="text-left text-xs font-medium text-muted-foreground p-4">{LANG.filter.autoRedemption}</th>
                    <th className="text-left text-xs font-medium text-muted-foreground p-4">{LANG.nav.plans}</th>
                    <th className="text-left text-xs font-medium text-muted-foreground p-4">{LANG.common.availableBalance}</th>
                    <th className="text-left text-xs font-medium text-muted-foreground p-4">{LANG.common.totalRewards}</th>
                    <th className="text-right text-xs font-medium text-muted-foreground p-4 sticky right-0 bg-card">{LANG.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((u) => {
                    const userStatus = (u.status ?? "ACTIVE") as "ACTIVE" | "INACTIVE";
                    const isInactive = userStatus === "INACTIVE";
                    return (
                    <tr key={u.id} className="hover:bg-muted/50 transition-colors">
                      <td className="p-4">
                        <UserStatusToggle
                          userId={u.id}
                          userName={u.name}
                          status={userStatus}
                          disabled={currentUser?.id === u.id}
                        />
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">{formatAdminUserLabel(u)}</span>
                          <span className="text-xs text-muted-foreground">{u.email || LANG.common.noData}</span>
                          {u.statusUpdatedAt && (
                            <span className="text-[10px] text-muted-foreground mt-0.5">
                              {LANG.admin.statusUpdated}: {new Date(u.statusUpdatedAt).toLocaleDateString("en-GB")}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        {currentUser?.id === u.id ? (
                          <AutoPayModeBadge mode={u.autoPayMode ?? "NONE"} />
                        ) : (
                          <Select
                            value={u.autoPayMode ?? "NONE"}
                            onValueChange={(v) => handleAutopayChange(u.id, v as AutoPayModeValue)}
                            disabled={autopayUpdatingUserId === u.id}
                          >
                            <SelectTrigger className="h-8 w-[100px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {AUTO_PAY_MODES.map((m) => (
                                <SelectItem key={m} value={m}>{autoPayModeLabel(m)}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </td>
                      <td className="p-4 text-sm font-semibold">{u.totalPackages}</td>
                      <td className="p-4 text-sm font-semibold whitespace-nowrap">{formatCredits(u.currentBalance)}</td>
                      <td className="p-4 text-sm font-semibold whitespace-nowrap">{formatCredits(u.totalRewardsCredited ?? 0)}</td>
                      <td className="p-4 text-right sticky right-0 bg-card group-hover:bg-muted/50">
                        <div className="flex items-center gap-1 justify-end">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 w-8 p-0"
                            title={LANG.admin.assignPlanAction}
                            disabled={isInactive}
                            onClick={() => openAssignModal(u.id, u.name, u.autoPayMode)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="outline" className="h-8 w-8 p-0" title={LANG.admin.viewPlans} onClick={() => navigate(`/admin/packages?userId=${u.id}`)}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="outline" className="h-8 w-8 p-0" title={LANG.plans.viewLedger} onClick={() => navigate(`/wallet/ledger?userId=${u.id}`)}>
                            <BookOpen className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="outline" className="h-8 w-8 p-0" title={LANG.admin.verifyBankDetails} onClick={() => openBankVerifyModal(u.id, u.name)}>
                            <Landmark className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                  })}
                  {filtered.length === 0 && (
                    <tr><td colSpan={7} className="text-center text-muted-foreground py-12">{LANG.admin.noUsers}</td></tr>
                  )}
                </tbody>
              </table>

            </div>

            {(hasNextPage || isFetchingNextPage) && (
              <div ref={loadMoreRef} className="flex justify-center py-6">
                {isFetchingNextPage ? (
                  <div className="h-6 w-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                ) : (
                  <button
                    type="button"
                    onClick={() => fetchNextPage()}
                    className="h-9 px-4 rounded-lg bg-muted text-sm font-medium hover:bg-muted/80 transition-colors"
                  >
                    Load more
                  </button>
                )}
              </div>
            )}

          </>
        )}
      </div>

      {/* Assign Plan Modal */}
      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{LANG.admin.assignPlanAction}</DialogTitle>
            <DialogDescription>{LANG.plans.assignPlanTo(selectedUserName)}</DialogDescription>
          </DialogHeader>
          <AssignPlanForm
            pkgAmount={pkgAmount}
            onAmountChange={setPkgAmount}
            planType={planType}
            plans={plans}
            plansError={planCatalog.isError ? planCatalog.error.message : undefined}
            onPlanChange={setPlanType}
            businessAddedBy={businessAddedBy}
            onBusinessAddedByChange={setBusinessAddedBy}
            chequeNumber={chequeNumber}
            onChequeNumberChange={setChequeNumber}
            redemptionLocked={redemptionLocked}
            onRedemptionLockedChange={setRedemptionLocked}
          />
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handlePreviewSchedule}
              disabled={!pkgAmount || !selectedAssignPlan}
              className="w-full sm:w-auto"
            >
              <FlaskConical className="h-4 w-4" />
              {LANG.simulator.previewSchedule}
            </Button>
            <div className="flex gap-2 w-full sm:w-auto sm:ml-auto">
              <Button variant="outline" onClick={() => setAssignOpen(false)}>{LANG.common.cancel}</Button>
              <Button
                onClick={() => assignMutation.mutate()}
                disabled={!pkgAmount || !selectedAssignPlan || !businessAddedBy || !chequeNumber.trim() || assignMutation.isPending}
              >
                {assignMutation.isPending ? LANG.common.assigning : LANG.plans.assignPlan}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <VerifyBankDetailsModal
        open={bankVerifyOpen}
        onOpenChange={setBankVerifyOpen}
        userId={selectedUserId}
        userName={selectedUserName}
      />
    </AdminLayout>
  );
}
