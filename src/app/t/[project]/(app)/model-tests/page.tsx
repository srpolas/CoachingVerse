import { redirect } from "next/navigation";

export default async function ModelTestsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project } = await params;
  // Keep the tenant prefix so direct /t/<slug> access stays on the tenant.
  redirect(`/t/${project}/exams?category=MODEL_TEST`);
}
