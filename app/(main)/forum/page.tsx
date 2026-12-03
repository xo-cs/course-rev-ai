import type { Metadata } from "next";
import { ForumHome } from "@/components/forum/ForumHome";

export const metadata: Metadata = { title: "Forum" };

export default function ForumPage() {
  return <ForumHome />;
}
