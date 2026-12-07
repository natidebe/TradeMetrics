import { TradeEditor } from "@/components/views/TradeEditor";
// The editor reads the id from the address bar, so this shell can be cached
// once and opened offline for any trade.
export default function EditTrade() {
  return <TradeEditor editing />;
}
