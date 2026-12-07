import { AlertTriangle, PlayCircle, WifiOff } from "lucide-react";
import { motion } from "framer-motion";
import { RECORDED_DEMO_QUERIES } from "../../data/recordedDemo";

interface StatusBannerProps {
  variant: "offline" | "error" | "empty";
  title: string;
  message: string;
  onActivateDemo?: (query: string) => void;
}

export function StatusBanner({
  variant,
  title,
  message,
  onActivateDemo,
}: StatusBannerProps) {
  const isOffline = variant === "offline";
  const isError = variant === "error";

  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={`rounded-2xl border p-4 ${
        isOffline
          ? "border-amber-500/30 bg-amber-500/10 text-amber-100"
          : isError
          ? "border-rose-500/30 bg-rose-500/10 text-rose-100"
          : "border-[#303540] bg-[#20232A] text-[#E8EAF0]"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          {isOffline ? (
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          ) : (
            <AlertTriangle
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                isError ? "text-rose-400" : "text-[#8B9CFF]"
              }`}
            />
          )}
          <div>
            <p className="text-sm font-semibold">{title}</p>
            <p className="mt-0.5 text-xs text-[#A1A6B3]">{message}</p>
          </div>
        </div>

        {onActivateDemo && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => onActivateDemo(RECORDED_DEMO_QUERIES[0])}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#8B9CFF] px-3.5 py-2 text-xs font-semibold text-[#0B0D12] transition-opacity hover:opacity-90"
          >
            <PlayCircle className="h-4 w-4" />
            <span>Mode Demo Terekam</span>
          </motion.button>
        )}
      </div>
    </motion.div>
  );
}
