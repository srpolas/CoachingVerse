type DocumentHeaderProps = {
  name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  eiin?: string | null;
  logoUrl?: string | null;
  /** A full-width letterhead image; replaces the name and address block. */
  headerUrl?: string | null;
  title: string;
  subtitle?: string | null;
};

/**
 * Institution heading for a printed document: the uploaded letterhead when
 * there is one, otherwise the name, address and contact line.
 */
export function DocumentHeader({
  name,
  address,
  phone,
  email,
  eiin,
  logoUrl,
  headerUrl,
  title,
  subtitle,
}: DocumentHeaderProps) {
  const contact = [
    eiin ? `EIIN: ${eiin}` : null,
    phone ? `Phone: ${phone}` : null,
    email,
  ].filter(Boolean);

  return (
    <div className="border-b-2 border-slate-800 pb-3 text-center text-slate-900">
      {headerUrl ? (
        <img src={headerUrl} alt={name} className="mx-auto max-h-28 w-auto" />
      ) : (
        <>
          {logoUrl ? (
            <img
              src={logoUrl}
              alt=""
              className="mx-auto mb-1 h-14 w-14 object-contain"
            />
          ) : null}
          <p className="text-xl font-bold uppercase leading-tight">{name}</p>
          {address ? <p className="text-xs">{address}</p> : null}
          {contact.length > 0 ? (
            <p className="text-xs">{contact.join(" · ")}</p>
          ) : null}
        </>
      )}
      <p className="mt-2 inline-block rounded-md border border-slate-800 px-4 py-1 text-sm font-semibold uppercase tracking-wide">
        {title}
      </p>
      {subtitle ? <p className="mt-1 text-sm font-medium">{subtitle}</p> : null}
    </div>
  );
}
