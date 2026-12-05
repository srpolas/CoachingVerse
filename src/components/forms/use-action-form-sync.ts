"use client";

import { useEffect, useRef, type FormEvent, type RefObject } from "react";

type AnyFormState = { error?: unknown; success?: unknown } | null;

function reactProps(node: Element): Record<string, unknown> | null {
  const key = Object.keys(node).find((name) =>
    name.startsWith("__reactProps$"),
  );
  if (!key) return null;
  return (node as unknown as Record<string, unknown>)[key] as Record<
    string,
    unknown
  >;
}

function isControlled(node: Element): boolean {
  const props = reactProps(node);
  return Boolean(props && (props.value !== undefined || props.checked !== undefined));
}

/**
 * React resets a `<form action>` once the action finishes. The reset event it
 * fires does not bubble, so it cannot be cancelled from the form; instead this
 * repairs the form afterwards:
 *
 *  - controlled fields are re-synced from React state (the browser reset them
 *    to their attributes and React never re-applies, leaving e.g. ticked
 *    checkboxes or a chosen select out of step with the component), and
 *  - on a rejected save the values the user typed are put back.
 *
 * `clearOnSuccess` keeps the usual "cleared for the next entry" behaviour of
 * create forms by clearing their uncontrolled fields after a successful save.
 */
export function useActionFormSync(
  formRef: RefObject<HTMLFormElement | null>,
  state: AnyFormState,
  { clearOnSuccess = false }: { clearOnSuccess?: boolean } = {},
) {
  const submitted = useRef<FormData | null>(null);

  const remember = (event: FormEvent<HTMLFormElement>) => {
    submitted.current = new FormData(event.currentTarget);
  };

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    if (state?.error && submitted.current) {
      restoreFromSnapshot(form, submitted.current);
    }
    for (const element of Array.from(form.elements)) {
      const props = reactProps(element);
      if (!props || !isControlled(element)) continue;
      if (element instanceof HTMLInputElement) {
        if (props.checked !== undefined) {
          element.checked = Boolean(props.checked);
        }
        if (props.value !== undefined) {
          element.value = String(props.value);
        }
      } else if (
        (element instanceof HTMLSelectElement ||
          element instanceof HTMLTextAreaElement) &&
        props.value !== undefined
      ) {
        element.value = String(props.value);
      }
    }
    if (state?.success && clearOnSuccess) {
      resetUncontrolledFields(form);
    }
  }, [state, clearOnSuccess, formRef]);

  return remember;
}

/** Puts back what the user had typed, for fields React does not control. */
function restoreFromSnapshot(form: HTMLFormElement, data: FormData) {
  for (const element of Array.from(form.elements)) {
    if (
      !(element instanceof HTMLInputElement) &&
      !(element instanceof HTMLSelectElement) &&
      !(element instanceof HTMLTextAreaElement)
    ) {
      continue;
    }
    if (
      !element.name ||
      element.type === "file" ||
      element.type === "hidden" ||
      element.type === "button" ||
      element.type === "submit" ||
      element.type === "reset" ||
      isControlled(element)
    ) {
      continue;
    }
    const values = data.getAll(element.name);
    if (element instanceof HTMLSelectElement && element.multiple) {
      for (const option of Array.from(element.options)) {
        option.selected = values.includes(option.value);
      }
    } else if (element instanceof HTMLInputElement) {
      if (element.type === "checkbox") {
        element.checked = values.includes(element.value);
      } else if (element.type === "radio") {
        element.checked = element.value === values[0];
      } else {
        element.value = String(values[0] ?? "");
      }
    } else {
      element.value = String(values[0] ?? "");
    }
  }
}

/** Clears the fields React does not control and leaves controlled ones alone. */
function resetUncontrolledFields(form: HTMLFormElement) {
  for (const element of Array.from(form.elements)) {
    if (
      !(element instanceof HTMLInputElement) &&
      !(element instanceof HTMLSelectElement) &&
      !(element instanceof HTMLTextAreaElement)
    ) {
      continue;
    }
    if (!element.name) continue;
    if (element instanceof HTMLInputElement) {
      if (
        element.type === "hidden" ||
        element.type === "button" ||
        element.type === "submit" ||
        element.type === "reset"
      ) {
        continue;
      }
      if (element.type === "file") {
        element.value = "";
        continue;
      }
    }
    if (isControlled(element)) continue;
    const props = reactProps(element);
    if (element instanceof HTMLInputElement) {
      if (element.type === "checkbox" || element.type === "radio") {
        element.checked = Boolean(props ? props.defaultChecked : false);
      } else {
        element.value =
          props && props.defaultValue != null ? String(props.defaultValue) : "";
      }
    } else if (element instanceof HTMLSelectElement && element.multiple) {
      const fallback = props ? props.defaultValue : null;
      for (const option of Array.from(element.options)) {
        option.selected = Array.isArray(fallback)
          ? fallback.map(String).includes(option.value)
          : false;
      }
    } else {
      element.value =
        props && props.defaultValue != null ? String(props.defaultValue) : "";
    }
  }
}
