import customers from "@/data/customers.json";
import type { Customer } from "@/lib/types";

const CUSTOMERS: Customer[] = customers as Customer[];

export function listCustomers(): Customer[] {
  return CUSTOMERS;
}

export function getCustomer(id: string): Customer | undefined {
  return CUSTOMERS.find((c) => c.id === id);
}
