import { TradeEditor } from "@/components/views/TradeEditor";
export const metadata = { title: "Add trade" };
export default function NewTrade() {
  return <TradeEditor editing={false} />;
}
