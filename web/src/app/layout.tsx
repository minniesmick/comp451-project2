import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Paper agents · NER mission control",
  description: "Multi-agent research assistant over a Neo4j knowledge graph of 25 named entity recognition papers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
