import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/ComingSoon";

export const metadata: Metadata = { title: "Fair Housing | Punya Homes" };

export default function Page() {
  return <ComingSoon title="Fair Housing" />;
}
