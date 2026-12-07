import type { ReactNode } from "react";
import type { HealthResponse } from "../../features/search/types";
import { TopHeader } from "./TopHeader";

interface AppShellProps {
  children: ReactNode;
  health?: HealthResponse;
  isOffline: boolean;
  onResetSearch: () => void;
  headerSearchSlot?: ReactNode;
}

export function AppShell({
  children,
  health,
  isOffline,
  onResetSearch,
  headerSearchSlot,
}: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#0B0D12] text-[#E8EAF0]">
      <TopHeader
        health={health}
        isOffline={isOffline}
        onResetSearch={onResetSearch}
        centerSlot={headerSearchSlot}
      />
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
