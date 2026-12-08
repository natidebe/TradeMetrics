import Nav from "@/components/Nav";
import { Toaster } from "@/components/Toast";
import { AppSync } from "@/components/Worker";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skipLink" href="#main">
        Skip to content
      </a>
      <AppSync />
      <Nav />
      <main className="workspace" id="main" tabIndex={-1}>
        {children}
      </main>
      <Toaster />
    </>
  );
}
