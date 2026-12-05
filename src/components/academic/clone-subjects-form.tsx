"use client";

import { useEffect, useActionState, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, Search } from "lucide-react";
import {
  cloneSubjectPreview,
  cloneSubjects,
  type ClonePreview,
} from "@/server/actions/academic";
import type { FormState } from "@/components/forms/record-form";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";

export type CloneClassOption = {
  id: string;
  name: string;
  subjectCount: number;
};

type LoadedPreview = Extract<ClonePreview, { ok: true }>;

const conflictMessage =
  "Source class and target class cannot be the same. Please choose different classes.";

/**
 * Copies a class's subjects (with components, teachers and two-paper links)
 * into another class. The preview loads as soon as both classes are chosen.
 */
export function CloneSubjectsForm({
  classes,
  initialSourceId,
}: {
  classes: CloneClassOption[];
  initialSourceId: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    cloneSubjects,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [sourceId, setSourceId] = useState(initialSourceId);
  const [targetId, setTargetId] = useState("");
  const [preview, setPreview] = useState<LoadedPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  const loadPreview = async (source: string, target: string) => {
    setLoading(true);
    setPreviewError(null);
    try {
      const result = await cloneSubjectPreview(source, target);
      if (!result.ok) {
        setPreview(null);
        setPreviewError(result.error);
      } else {
        setPreview(result);
        setSelected(result.subjects.map((subject) => subject.id));
      }
    } catch {
      setPreview(null);
      setPreviewError("Could not load the preview. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const changeSource = (value: string) => {
    setSourceId(value);
    setPreview(null);
    if (value && targetId) {
      if (value === targetId) {
        window.alert(conflictMessage);
        setTargetId("");
      } else {
        void loadPreview(value, targetId);
      }
    }
  };

  const changeTarget = (value: string) => {
    if (value && value === sourceId) {
      window.alert(conflictMessage);
      return;
    }
    setTargetId(value);
    setPreview(null);
    if (value && sourceId) void loadPreview(sourceId, value);
  };

  // A successful clone changed the target class, so the "already exists"
  // flags in the preview are stale until it is loaded again.
  useEffect(() => {
    if (state?.success && sourceId && targetId) {
      void loadPreview(sourceId, targetId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.success]);

  const visible = (preview?.subjects ?? []).filter((subject) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return (
      subject.name.toLowerCase().includes(needle) ||
      subject.code.toLowerCase().includes(needle)
    );
  });
  const allVisiblePicked =
    visible.length > 0 && visible.every((subject) => selected.includes(subject.id));
  const conflicts = preview?.subjects.filter((s) => s.existsInTarget).length ?? 0;

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );

  const toggleAllVisible = () =>
    setSelected((current) => {
      const ids = visible.map((subject) => subject.id);
      return allVisiblePicked
        ? current.filter((id) => !ids.includes(id))
        : Array.from(new Set([...current, ...ids]));
    });

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={rememberValues}
      className="space-y-6"
    >
      <input type="hidden" name="sourceClassId" value={sourceId} />
      <input type="hidden" name="targetClassId" value={targetId} />
      <input type="hidden" name="subjectIds" value={JSON.stringify(selected)} />

      {state?.error ? (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </div>
      ) : null}
      {state?.success ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <span>{state.success}</span>
          {targetId ? (
            <Link
              href={`/subjects?classId=${targetId}`}
              className="font-medium underline underline-offset-4"
            >
              Open the target class subjects
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Source class (copy from)"
          htmlFor="sourcePick"
          hint="The class that already has the subjects you want."
        >
          <Select
            id="sourcePick"
            value={sourceId}
            onChange={(event) => changeSource(event.target.value)}
          >
            <option value="">Select source class</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name} ({cls.subjectCount} subject{cls.subjectCount === 1 ? "" : "s"})
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Target class (copy into)"
          htmlFor="targetPick"
          hint="The class that receives the copies."
        >
          <Select
            id="targetPick"
            value={targetId}
            onChange={(event) => changeTarget(event.target.value)}
          >
            <option value="">Select target class</option>
            {classes
              .filter((cls) => cls.id !== sourceId)
              .map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.subjectCount} subject{cls.subjectCount === 1 ? "" : "s"})
                </option>
              ))}
          </Select>
        </Field>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Options and conflict rules</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="copyComponents"
              defaultChecked
              className="mt-0.5 h-4 w-4"
            />
            <span>
              <span className="font-medium">Assessment components</span>
              <span className="block text-xs text-muted-foreground">
                Copies the CQ, MCQ, practical and continuous-assessment setup.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="copyTeachers"
              defaultChecked
              className="mt-0.5 h-4 w-4"
            />
            <span>
              <span className="font-medium">Assigned teachers</span>
              <span className="block text-xs text-muted-foreground">
                Assigns the same teachers to the copied subjects.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="rebindSubjects"
              defaultChecked
              className="mt-0.5 h-4 w-4"
            />
            <span>
              <span className="font-medium">Re-link paired subjects</span>
              <span className="block text-xs text-muted-foreground">
                Re-binds two-paper subjects, such as Bangla 1st and 2nd paper.
              </span>
            </span>
          </label>
          <fieldset className="sm:col-span-3">
            <legend className="text-sm font-medium">
              If a subject already exists in the target class
            </legend>
            <div className="mt-2 flex flex-wrap gap-6 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="conflictAction"
                  value="skip"
                  defaultChecked
                  className="h-4 w-4"
                />
                Skip — keep the existing subject untouched
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="conflictAction"
                  value="overwrite"
                  className="h-4 w-4"
                />
                Overwrite — update it to match the source
              </label>
            </div>
          </fieldset>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle>Subjects to clone</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {preview ? (
              <>
                <Badge tone="info">{selected.length} selected</Badge>
                <Badge tone="neutral">{preview.sourceCount} available</Badge>
                {conflicts > 0 ? (
                  <Badge tone="warning">{conflicts} already in target</Badge>
                ) : null}
              </>
            ) : null}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter subjects"
                aria-label="Filter subjects"
                className="h-9 w-48 pl-8"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="flex items-center gap-2 py-8 text-center text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Inspecting subjects
              and checking the target class for conflicts…
            </p>
          ) : previewError ? (
            <p className="py-8 text-center text-sm text-destructive">
              {previewError}
            </p>
          ) : !preview ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Select a source class and a target class above to preview the
              subjects for cloning.
            </p>
          ) : preview.subjects.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              The source class has no subjects to clone.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label="Select all filtered subjects"
                        checked={allVisiblePicked}
                        onChange={toggleAllVisible}
                        className="h-4 w-4"
                      />
                    </th>
                    <th className="px-3 py-2">Code</th>
                    <th className="px-3 py-2">Subject</th>
                    <th className="px-3 py-2">Components</th>
                    <th className="px-3 py-2">Paired with</th>
                    <th className="px-3 py-2">Teachers</th>
                    <th className="px-3 py-2 text-center">Target status</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((subject, index) => (
                    <tr
                      key={subject.id}
                      className="border-b border-border last:border-0 hover:bg-muted/40"
                    >
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${subject.name}`}
                          checked={selected.includes(subject.id)}
                          onChange={() => toggle(subject.id)}
                          className="h-4 w-4"
                        />
                      </td>
                      <td className="px-3 py-2 font-medium">{subject.code || "—"}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium">{subject.name}</span>
                        {subject.groups.length > 0 ? (
                          <span className="block text-xs text-muted-foreground">
                            {subject.groups.join(", ")}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {subject.components.join(", ") || "—"}
                      </td>
                      <td className="px-3 py-2 text-xs">{subject.boundName || "—"}</td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {subject.teachers.join(", ") || "—"}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {subject.existsInTarget ? (
                          <Badge tone="warning">Already exists</Badge>
                        ) : (
                          <Badge tone="success">New</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                  {visible.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-3 py-6 text-center text-sm text-muted-foreground"
                      >
                        No subject matches the filter.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={pending || !preview || selected.length === 0}
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Clone {selected.length} subject{selected.length === 1 ? "" : "s"}
        </Button>
        <Link href="/subjects">
          <Button type="button" variant="outline">
            Back to subjects
          </Button>
        </Link>
      </div>
    </form>
  );
}
