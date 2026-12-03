// Link to the stateless .ics download for a set of sections (GET /api/ics).
export function semesterIcsHref(entries: { courseId: string; section: string }[], weeks = 16) {
  const s = entries
    .slice(0, 12)
    .map((e) => `${e.courseId}:${e.section}`)
    .join(",");
  return `/api/ics?s=${encodeURIComponent(s)}&weeks=${weeks}`;
}
