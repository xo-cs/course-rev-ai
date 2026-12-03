import type { Metadata } from "next";
import { ProjectRoom } from "@/components/projects/ProjectRoom";

export const metadata: Metadata = { title: "Project room" };
// Room codes are only known at request time (the app shell reads the URL), so this page may block.
export const instant = false;

export default async function ProjectRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <ProjectRoom code={code.toUpperCase().slice(0, 6)} />;
}
