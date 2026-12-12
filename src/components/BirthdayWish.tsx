import { Cake, Sparkles } from "lucide-react";
import { birthdayFirstName } from "@/lib/birthday";
import { LANG } from "@/lib/language";

export function BirthdayWish({ fullName }: { fullName?: string | null }) {
  const name = birthdayFirstName(fullName);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-warning/30 bg-card shadow-elevated animate-slide-up-fade">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(100%_90%_at_0%_0%,hsl(38_95%_62%/0.32),transparent_58%),radial-gradient(80%_90%_at_100%_120%,hsl(168_72%_42%/0.16),transparent_52%)]"
      />
      <span aria-hidden className="absolute right-5 top-4 h-1.5 w-1.5 rounded-full bg-warning" />
      <span aria-hidden className="absolute right-9 top-7 h-1 w-1 rounded-full bg-accent" />
      <span aria-hidden className="absolute right-6 top-9 h-1 w-1 rounded-full bg-warning/60" />

      <div className="relative flex items-start gap-3.5 px-4 py-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-warning to-[hsl(24_88%_50%)] text-white shadow-md">
          <Cake className="h-5 w-5" strokeWidth={2.25} />
        </div>
        <div className="min-w-0 pr-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-warning-foreground/70">
            <Sparkles className="h-3 w-3 text-warning" />
            {LANG.dashboard.birthdayEyebrow}
          </p>
          <p className="mt-1 text-[18px] font-bold leading-tight tracking-tight text-foreground">
            {LANG.dashboard.birthdayTitle(name)}
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            {LANG.dashboard.birthdayMessage}
          </p>
        </div>
      </div>
    </div>
  );
}
