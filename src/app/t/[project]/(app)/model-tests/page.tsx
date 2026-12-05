import { redirect } from "next/navigation";

export default function ModelTestsPage() {
  redirect("/exams?category=MODEL_TEST");
}
