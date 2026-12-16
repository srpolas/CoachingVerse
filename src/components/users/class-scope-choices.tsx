/**
 * Class scope checkboxes on the user form. Leaving every box clear gives the
 * account every class; ticking some limits it to those classes on the screens
 * that filter by class.
 */
export function ClassScopeChoices({
  classes,
  selected = [],
}: {
  classes: Array<{ id: string; name: string }>;
  selected?: string[];
}) {
  const chosen = new Set(selected);
  return (
    <fieldset className="rounded-xl border border-border p-4">
      <legend className="px-1 text-sm font-medium">Class scope</legend>
      <p className="mb-3 text-xs text-muted-foreground">
        Limit this account to the classes ticked below on class-filtered
        screens — marks, attendance sheets and reports. Leave all unticked to
        allow every class.
      </p>
      {classes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No classes yet.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          {classes.map((cls) => (
            <label key={cls.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="classIds"
                value={cls.id}
                defaultChecked={chosen.has(cls.id)}
                className="h-4 w-4 rounded border-input"
              />
              {cls.name}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
