/**
 * Bangladesh school grading engine — component conversion, individual
 * passing, fourth-subject bonus, bound papers, GPA and merit ordering.
 *
 * Rules:
 *  - Absent => total 0, grade F, GP 0.
 *  - Each enabled component converts: raw / componentTotal * convertTo (when set).
 *  - INDIVIDUAL passing: any enabled component missing/below pass => subject fail.
 *  - Percentage = total / fullMark * 100; pass % = 33 or overallPassMark/fullMark*100.
 *  - Bands: >=80 A+ 5.00 | >=70 A 4.00 | >=60 A- 3.50 | >=50 B 3.00
 *           >=40 C 2.00 | >=pass D 1.00 | else F 0.00.
 */

export type ComponentConfig = {
  key: string;
  totalMark: number;
  passMark?: number;
  convertTo?: number | null;
  convertPass?: number | null;
};

export type SubjectConfig = {
  fullMark: number;
  overallPassMark: number;
  passingType: "OVERALL" | "INDIVIDUAL";
  components: ComponentConfig[];
};

export type ComponentMark = {
  key: string;
  marks?: number | null;
  isAbsent?: boolean;
};

export type SubjectResult = {
  totalMark: number;
  percentage: number;
  grade: string;
  gradePoint: number;
  passed: boolean;
  componentTotals: Record<string, number>;
};

const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export function gradeForPercentage(
  percentage: number,
  passPercentage = 33,
): { grade: string; gradePoint: number } {
  if (percentage >= 80) return { grade: "A+", gradePoint: 5 };
  if (percentage >= 70) return { grade: "A", gradePoint: 4 };
  if (percentage >= 60) return { grade: "A-", gradePoint: 3.5 };
  if (percentage >= 50) return { grade: "B", gradePoint: 3 };
  if (percentage >= 40) return { grade: "C", gradePoint: 2 };
  if (percentage >= passPercentage) return { grade: "D", gradePoint: 1 };
  return { grade: "F", gradePoint: 0 };
}

export function calculateSubject(
  config: SubjectConfig,
  marks: ComponentMark[],
  isAbsent = false,
): SubjectResult {
  if (isAbsent) {
    return {
      totalMark: 0,
      percentage: 0,
      grade: "F",
      gradePoint: 0,
      passed: false,
      componentTotals: {},
    };
  }

  const markByKey = new Map(marks.map((m) => [m.key, m]));
  let total = 0;
  let failedComponent = false;
  const componentTotals: Record<string, number> = {};

  for (const component of config.components) {
    const raw = markByKey.get(component.key)?.marks ?? null;
    // Clamp to the component's paper total so a typo cannot inflate the result.
    const mark =
      raw == null ? 0 : Math.min(Math.max(raw, 0), component.totalMark);

    let converted = mark;
    if (
      component.convertTo != null &&
      component.totalMark > 0
    ) {
      converted = (mark / component.totalMark) * component.convertTo;
    }
    componentTotals[component.key] = round2(converted);
    total += converted;

    if (config.passingType === "INDIVIDUAL" && component.passMark != null) {
      if (raw == null || mark < component.passMark) failedComponent = true;
    }
  }

  const fullMark = config.fullMark > 0 ? config.fullMark : 100;
  const totalMark = round2(total);
  const percentage = round2((totalMark / fullMark) * 100);
  const passPercentage =
    config.overallPassMark > 0
      ? (config.overallPassMark / fullMark) * 100
      : 33;

  if (failedComponent) {
    return {
      totalMark,
      percentage,
      grade: "F",
      gradePoint: 0,
      passed: false,
      componentTotals,
    };
  }

  const { grade, gradePoint } = gradeForPercentage(percentage, passPercentage);
  return {
    totalMark,
    percentage,
    grade,
    gradePoint,
    passed: grade !== "F",
    componentTotals,
  };
}

export type StudentSubjectType = "MAJOR" | "FOURTH" | "ADDITIONAL";

/** How one student did on one component (paper part) of a subject. */
export type ComponentOutcome = {
  key: string;
  /** Mark as written on the paper, before conversion. */
  raw: number | null;
  /** Mark after conversion into the subject total. */
  converted: number;
  /** Mark needed to pass this component on its own. */
  passMark: number | null;
};

export type OverallSubjectOutcome = {
  subjectId: string;
  type: StudentSubjectType;
  totalMark: number;
  fullMark: number;
  gradePoint: number;
  passed: boolean;
  /** Letter grade of a bound pair's combined result. */
  grade?: string;
  /** True when the student was absent for this subject. */
  absent?: boolean;
  /** Identifies a bound (two-paper) subject pair; both papers share this key. */
  boundGroup?: string;
  /** The three fields below let a bound pair be graded on its combined marks. */
  overallPassMark?: number;
  passingType?: "OVERALL" | "INDIVIDUAL";
  components?: ComponentOutcome[];
};

export type OverallResult = {
  gpa: number;
  totalMarks: number;
  status: "PASS" | "FAIL";
  compulsoryCount: number;
  fourthBonusMarks: number;
  fourthBonusGp: number;
  combined: OverallSubjectOutcome[];
};

/**
 * Grades a bound (two-paper) subject on the combined marks of its papers.
 *
 * The pair fails when a paper was absent, when either paper is marked
 * component-by-component and the papers together fall short of a component's
 * combined pass mark, or when the combined percentage is below the combined
 * overall pass percentage. Otherwise the usual grade bands apply, so one
 * strong paper can carry a weaker one.
 */
export function gradeBoundGroup(
  group: OverallSubjectOutcome[],
): Pick<SubjectResult, "totalMark" | "percentage" | "grade" | "gradePoint" | "passed"> & {
  fullMark: number;
} {
  const totalMark = round2(group.reduce((s, o) => s + o.totalMark, 0));
  const fullMark = round2(group.reduce((s, o) => s + o.fullMark, 0)) || 200;
  const percentage = round2((totalMark / fullMark) * 100);
  const passMark = round2(group.reduce((s, o) => s + (o.overallPassMark ?? 0), 0));
  const passPercentage = passMark > 0 ? (passMark / fullMark) * 100 : 33;

  let failed = group.some((o) => o.absent);
  if (!failed) {
    if (group.every((o) => o.components)) {
      if (group.some((o) => o.passingType === "INDIVIDUAL")) {
        const keys = new Set(group.flatMap((o) => o.components?.map((c) => c.key) ?? []));
        for (const key of keys) {
          let required = 0;
          let obtained = 0;
          for (const outcome of group) {
            for (const component of outcome.components ?? []) {
              if (component.key !== key) continue;
              required += component.passMark ?? 0;
              obtained += component.raw ?? 0;
            }
          }
          if (required > 0 && obtained < required) {
            failed = true;
            break;
          }
        }
      }
      if (!failed) failed = percentage < passPercentage;
    } else {
      // Without component detail each paper must pass on its own.
      failed = group.some((o) => !o.passed) || percentage < passPercentage;
    }
  }

  const { grade, gradePoint } = failed
    ? { grade: "F", gradePoint: 0 }
    : gradeForPercentage(percentage, passPercentage);
  return { totalMark, fullMark, percentage, grade, gradePoint, passed: !failed };
}

/**
 * Combines bound-subject pairs, applies the 4th-subject rules and computes GPA.
 * 4th subject: excluded from the divisor; adds max(0, mark-40) to total and
 * max(0, GP-2.00) to grade points; failing it never fails the student.
 * Additional subjects are excluded entirely.
 */
export function computeOverallResult(
  outcomes: OverallSubjectOutcome[],
): OverallResult {
  const combined: OverallSubjectOutcome[] = [];
  const boundGroups = new Map<string, OverallSubjectOutcome[]>();

  for (const outcome of outcomes) {
    if (outcome.boundGroup) {
      const group = boundGroups.get(outcome.boundGroup) ?? [];
      group.push(outcome);
      boundGroups.set(outcome.boundGroup, group);
    } else {
      combined.push(outcome);
    }
  }

  for (const [groupKey, group] of boundGroups) {
    combined.push({
      subjectId: groupKey,
      type: group[0]?.type ?? "MAJOR",
      ...gradeBoundGroup(group),
      boundGroup: groupKey,
    });
  }

  const compulsory = combined.filter((o) => o.type === "MAJOR");
  const fourth = combined.filter((o) => o.type === "FOURTH");

  const fourthTotal = fourth.reduce((s, o) => s + o.totalMark, 0);
  const fourthBonusMarks = Math.max(0, round2(fourthTotal - 40));
  const fourthBonusGp = fourth.reduce(
    (s, o) => s + Math.max(0, o.gradePoint - 2),
    0,
  );

  const totalMarks = round2(
    compulsory.reduce((s, o) => s + o.totalMark, 0) + fourthBonusMarks,
  );

  const failedCompulsory = compulsory.some((o) => !o.passed);
  if (failedCompulsory || compulsory.length === 0) {
    return {
      gpa: 0,
      totalMarks,
      status: "FAIL",
      compulsoryCount: compulsory.length,
      fourthBonusMarks,
      fourthBonusGp: round2(fourthBonusGp),
      combined,
    };
  }

  const gpa = Math.min(
    5,
    round2(
      (compulsory.reduce((s, o) => s + o.gradePoint, 0) + fourthBonusGp) /
        compulsory.length,
    ),
  );

  return {
    gpa,
    totalMarks,
    status: "PASS",
    compulsoryCount: compulsory.length,
    fourthBonusMarks,
    fourthBonusGp: round2(fourthBonusGp),
    combined,
  };
}

export type Rankable = {
  studentId: string;
  roll: number;
  status: "PASS" | "FAIL";
  gpa: number;
  totalMarks: number;
};

/** Merit ranking: pass first, GPA desc, total desc, roll asc. */
export function rankStudents<T extends Rankable>(rows: T[]): Array<T & { position: number }> {
  const sorted = [...rows].sort((a, b) => {
    if (a.status !== b.status) return a.status === "PASS" ? -1 : 1;
    if (b.gpa !== a.gpa) return b.gpa - a.gpa;
    if (b.totalMarks !== a.totalMarks) return b.totalMarks - a.totalMarks;
    return a.roll - b.roll;
  });
  return sorted.map((row, index) => ({ ...row, position: index + 1 }));
}
