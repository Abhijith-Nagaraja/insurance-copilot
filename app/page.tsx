import Link from "next/link";
import { listCustomers } from "@/lib/data/customers";

export default function Home() {
  const customers = listCustomers();
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-xl font-semibold mb-1 text-slate-900">Start a new roadside call</h1>
      <p className="text-sm text-slate-600 mb-6">
        Pick a customer to simulate an inbound roadside-assistance call.
      </p>
      <ul className="space-y-3">
        {customers.map((c) => (
          <li key={c.id} className="border border-slate-200 rounded-md p-4 hover:bg-slate-50">
            <Link href={`/claim/${c.id}`} className="block">
              <div className="font-medium text-slate-900">{c.name}</div>
              <div className="text-sm text-slate-600">
                {c.vehicle.year} {c.vehicle.make} {c.vehicle.model} · Policy {c.policyId}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
