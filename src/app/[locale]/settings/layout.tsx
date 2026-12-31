import type { Metadata } from "next";
import { SettingsSidebarNav } from "@/features/settings/settings-sidebar-nav";

export const metadata: Metadata = {
  title: "Settings | Playground",
  robots: { index: false },
};

interface LayoutProps {
  children: React.ReactNode;
}

export default function SettingsLayout({ children }: LayoutProps) {
  return (
    <div className="group/settings mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-8 md:flex-row">
        <aside className="w-full shrink-0 group-has-data-[slot=account-gate]/settings:hidden group-has-data-[slot=page-out-of-date]/settings:hidden group-has-data-[slot=sign-in-state]/settings:hidden group-has-data-[slot=signing-out]/settings:hidden md:w-56">
          <SettingsSidebarNav />
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
