import { TradeForm } from "@/components/TradeForm";
import { formOptions } from "@/lib/data";
import { journal } from "@/lib/supabase/server";
export default async function NewTrade() {
  const [options, { user }] = await Promise.all([formOptions(), journal()]);
  return (
    <>
      <header>
        <h1>Add trade</h1>
      </header>
      <TradeForm {...options} owner={user.id} />
    </>
  );
}
