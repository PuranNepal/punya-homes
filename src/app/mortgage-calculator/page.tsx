import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/ComingSoon";

export const metadata: Metadata = { title: "Mortgage Calculator | Punya Homes" };

export default function Page() {
  return <ComingSoon title="Mortgage Calculator" />;
}
