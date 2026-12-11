import { AutoPrint } from "@/components/print/auto-print";
import { PageSetup } from "@/components/print/page-setup";
import {
  AdmitCardDocument,
  admitPageSetup,
  type AdmitCardDocumentProps,
} from "@/components/print/admit-card";
import type { AdmitCardSettings } from "@/lib/exam-documents";
import { pagesOf } from "@/lib/exam-sheets";
import type { StudentAdmitCards } from "@/lib/admit-cards";

/**
 * Admit cards laid out for printing: one to a page, or two side by side.
 */
export function AdmitCardPages({
  cards,
  settings,
  twoInOne = false,
  autoPrint = false,
}: {
  cards: AdmitCardDocumentProps[];
  settings: AdmitCardSettings;
  twoInOne?: boolean;
  /** Opens the print dialog as soon as the cards are on screen. */
  autoPrint?: boolean;
}) {
  const setup = admitPageSetup(settings);
  const pages = twoInOne ? pagesOf(cards, 2) : pagesOf(cards, 1);

  return (
    <>
      {autoPrint ? <AutoPrint /> : null}
      <PageSetup size={setup.size} margin={setup.margin} />
      <div className="space-y-4 print:space-y-0">
        {pages.map((page, pageIndex) => (
          <div
            key={pageIndex}
            className="sheet-page mx-auto grid max-w-[210mm] gap-3 bg-white p-[5mm] print:max-w-none print:bg-transparent print:p-0"
            style={{ gridTemplateColumns: `repeat(${twoInOne ? 2 : 1}, minmax(0, 1fr))` }}
          >
            {page.map((card, index) => (
              <AdmitCardDocument key={pageIndex * 2 + index} {...card} twoInOne={twoInOne} />
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

/** A student's admit cards, one exam after the other. */
export function StudentAdmitCardList({ cards }: { cards: StudentAdmitCards }) {
  return (
    <div className="space-y-8">
      {cards.exams.map((exam) => (
        <section key={exam.id} className="space-y-2">
          <h2 className="no-print text-sm font-semibold">{exam.name}</h2>
          <AdmitCardPages cards={[exam.card]} settings={cards.settings} />
        </section>
      ))}
    </div>
  );
}
