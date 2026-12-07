import Nav from "@/components/Nav";
export const dynamic = "force-dynamic";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Nav />
      <main className="workspace">{children}</main>
    </>
  );
}
