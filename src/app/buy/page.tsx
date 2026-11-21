import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/ComingSoon";

export const metadata: Metadata = { title: "Buy a Home | Punya Homes" };

export default function Page() {
  return <ComingSoon title="Buy a Home" />;
}
