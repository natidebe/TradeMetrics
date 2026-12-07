import { notFound } from "next/navigation";
import { TradeForm } from "@/components/TradeForm";
import { formOptions, getTrade } from "@/lib/data";
export default async function EditTrade({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [trade, options] = await Promise.all([getTrade(id), formOptions()]);
  if (!trade) notFound();
  return (
    <>
      <header>
        <h1>Edit trade</h1>
      </header>
      <TradeForm trade={trade} {...options} owner={trade.id} />
    </>
  );
}
