import type { Metadata } from "next";
import { Contribute } from "./Contribute";

export const metadata: Metadata = { title: "نوشتن | زبون دشتی" };

export default function ContributePage() {
  return <Contribute />;
}
