import { redirect } from "next/navigation";
import { addBill } from "../../actions";
import { BillForm } from "@/components/bills";
import { Back, Shell } from "@/components/shell";
import { loadBills } from "@/lib/bills";
import { loadMe } from "@/lib/home";

export const metadata = { title: "Add a bill · CoHab" };

export default async function NewBill({ searchParams }: { searchParams: Promise<{ added?: string; missing?: string }> }) {
  const { added, missing } = await searchParams;
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const { bills } = await loadBills(home.id);
  const pockets = [...new Set(["Crew · Bills", ...bills.map((b) => b.pocket).filter(Boolean)])];
  const categories = [...new Set(["Housing", "Utilities", "Phone & internet", "Insurance", "Subscriptions", "Car", "Pets", ...bills.map((b) => b.category).filter(Boolean)])];
  return (
    <Shell active="bills">
      <Back href="/bills" label="Bills" />
      <h1>Add a bill</h1>
      {added && <p className="banner ok">Added. Here&rsquo;s a fresh one.</p>}
      {missing && <p className="error">Pick the next date it&rsquo;s due.</p>}
      <BillForm action={addBill} members={members} meId={user.id} pockets={pockets} categories={categories} submit="Add it" another />
    </Shell>
  );
}
