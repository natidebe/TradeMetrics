import Nav from "@/components/Nav";
import { Toaster } from "@/components/Toast";
import { AppSync } from "@/components/Worker";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppSync />
      <Nav />
      <main className="workspace">{children}</main>
      <Toaster />
    </>
  );
}
