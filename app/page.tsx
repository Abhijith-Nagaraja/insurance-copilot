import Link from "next/link";
import { listCustomers } from "@/lib/data/customers";

export default function Home() {
  const customers = listCustomers();
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-2xl font-semibold mb-2">InsureCo Co-Pilot — Demo</h1>
      <p className="text-sm text-gray-600 mb-6">
        Pick a customer to simulate an inbound roadside-assistance call.
      </p>
      <ul className="space-y-3">
        {customers.map((c) => (
          <li key={c.id} className="border rounded-md p-4 hover:bg-gray-50">
            <Link href={`/claim/${c.id}`} className="block">
              <div className="font-medium">{c.name}</div>
              <div className="text-sm text-gray-600">
                {c.vehicle.year} {c.vehicle.make} {c.vehicle.model} · Policy {c.policyId}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
