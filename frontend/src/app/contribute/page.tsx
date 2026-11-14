import type { Metadata } from "next";
import { Contribute } from "./Contribute";

export const metadata: Metadata = { title: "مشارکت | زبون دشتی" };

export default function ContributePage() {
  return <Contribute />;
}
