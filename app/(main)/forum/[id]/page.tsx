import type { Metadata } from "next";
import { ForumThread } from "@/components/forum/ForumThread";

export const metadata: Metadata = { title: "Forum thread" };
// Thread ids are only known at request time (the app shell reads the URL), so this page may block.
export const instant = false;

export default async function ForumThreadPage({ params }: PageProps<"/forum/[id]">) {
  const { id } = await params;
  return <ForumThread id={decodeURIComponent(id)} />;
}
