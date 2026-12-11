import type { ReactNode } from "react";
import { WorkspaceProvider } from "@/components/WorkspaceProvider";
import { AppShell } from "@/components/AppShell";

// Shell for the signed-in workspace. The sign-in page lives outside this group.
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider>
      <AppShell>{children}</AppShell>
    </WorkspaceProvider>
  );
}
