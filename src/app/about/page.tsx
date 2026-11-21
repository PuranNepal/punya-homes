import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/ComingSoon";

export const metadata: Metadata = { title: "About Punya | Punya Homes" };

export default function Page() {
  return <ComingSoon title="About Punya" />;
}
