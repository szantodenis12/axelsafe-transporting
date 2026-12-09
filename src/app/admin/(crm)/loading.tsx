import { Skeleton } from "@/components/admin/ui";

/** Suspense boundary for every admin page: the shell stays, the content shows a skeleton while data loads. */
export default function Loading() {
  return <Skeleton />;
}
