import type { Metadata } from "next";
import FlockExperiment from "./FlockExperiment";

export const metadata: Metadata = {
  title: "Flock experiment",
  description: "Interactive murmuration prototype with cursor tracking.",
};

export default function FlockExperimentPage() {
  return <FlockExperiment />;
}
