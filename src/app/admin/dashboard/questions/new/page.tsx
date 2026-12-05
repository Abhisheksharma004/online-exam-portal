"use client";

import React, { useMemo, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/components/ToastProvider";
import { useAdmin, UiQuestionInput, UiQuestionItem } from "@/context/AdminContext";
import { MockTest } from "@/types/exam";
import {
  computePerQuestionMarks,
  parseNegativeMarksValue,
} from "@/lib/questionScoring";

const getOptionLabel = (idx: number) => String.fromCharCode(65 + idx);
const MAX_OPTIONS_PER_QUESTION = 6; // Supports A, B, C, D, E, F

function getNegativeMarkingStatus(raw?: string): {
  hasNegative: boolean;
  label: string;
} {
  const val = (raw || "").trim();
  const isNone =
    !val ||
    /^(no|none|nil|n\/a|0+(?:\.0+)?(?:\s*marks?)?|no\s+negative.*)$/i.test(val);
  if (isNone) {
    return { hasNegative: false, label: "No" };
  }
  return {
    hasNegative: true,
    label: /^yes\b/i.test(val) ? val : `Yes (${val})`,
  };
}

interface QuestionDraftSlot {
  slotIndex: number;
  questionText: string;
  options: string[];
  correctOption: number;
  explanation: string;
}

interface ParsedImportedQuestion {
  questionNumber?: number;
  section?: string;
  questionText: string;
  options: string[];
  correctOption: number;
  explanation: string;
}

function normalizeCorrectIndex(raw: unknown, optionCount: number): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const idx = Math.trunc(raw);
    return Math.min(Math.max(idx, 0), optionCount - 1);
  }
  const str = String(raw ?? "").trim().toUpperCase();
  if (!str) return 0;

  // Accept "A".."F", "OPT A", "OPTION B"
  const letterMatch = str.match(/(?:OPT(?:ION)?\s*)?([A-F])$/);
  if (letterMatch) {
    const idx = letterMatch[1].charCodeAt(0) - 65;
    return Math.min(Math.max(idx, 0), optionCount - 1);
  }

  // Accept numeric string ("1".."6" 1-based, or "0")
  if (/^\d+$/.test(str)) {
    const num = Number(str);
    const idx = num === 0 ? 0 : num - 1;
    return Math.min(Math.max(idx, 0), optionCount - 1);
  }

  return 0;
}

function normalizeOptionsList(rawOptions: string[], rawCorrect?: unknown): {
  options: string[];
  correctOption: number;
} {
  const cleaned = rawOptions.slice(0, MAX_OPTIONS_PER_QUESTION).map((o) => String(o ?? "").trim());
  let lastNonEmpty = 3; // minimum 4 options (A-D)
  for (let i = 4; i < cleaned.length; i++) {
    if (cleaned[i]) lastNonEmpty = i;
  }

  // Ensure if correct option points to E/F we retain up to that index
  const tentativeCount = Math.max(4, Math.min(MAX_OPTIONS_PER_QUESTION, lastNonEmpty + 1));
  const preliminaryCorrect = normalizeCorrectIndex(rawCorrect, MAX_OPTIONS_PER_QUESTION);
  const finalLength = Math.max(tentativeCount, preliminaryCorrect + 1);

  const options = Array.from({ length: finalLength }, (_, i) => cleaned[i] || "");
  return {
    options,
    correctOption: normalizeCorrectIndex(rawCorrect, options.length),
  };
}

function detectDelimiter(cleanText: string): string {
  const firstLine = cleanText.split(/\r?\n/)[0] || "";
  let inQuotes = false;
  let commas = 0;
  let tabs = 0;
  let semis = 0;

  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ",") commas++;
      else if (ch === "\t") tabs++;
      else if (ch === ";") semis++;
    }
  }

  if (tabs > commas && tabs >= semis) return "\t";
  if (semis > commas && semis > tabs) return ";";
  return ",";
}

function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(clean);

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

function parseImportedQuestions(raw: string): {
  items: ParsedImportedQuestion[];
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { items: [], error: null };

  const matrix = parseCsvMatrix(trimmed);
  if (matrix.length === 0) {
    return { items: [], error: "No rows detected in CSV file." };
  }

  const maxCols = matrix.reduce((m, r) => Math.max(m, r.length), 0);
  if (maxCols <= 1) {
    return {
      items: [],
      error: "Invalid CSV format. Download the CSV template above for reference.",
    };
  }

  const headerCells = matrix[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const questionAliases = [
    "question",
    "questiontext",
    "questionen",
    "questions",
    "questionstatement",
    "statement",
    "que",
    "ques",
    "q",
    "title",
    "prompt",
  ];
  const optAAliases = ["optiona", "opta", "option1", "opt1", "choicea", "choice1", "a"];

  const hasHeader =
    headerCells.some((h) => questionAliases.includes(h)) ||
    headerCells.some((h) => optAAliases.includes(h));

  const findCol = (aliases: string[], fallback: number) => {
    if (!hasHeader) return fallback;
    return headerCells.findIndex((h) => aliases.includes(h));
  };

  const dataRows = hasHeader ? matrix.slice(1) : matrix;
  const colQNo = hasHeader
    ? findCol(["questionnumber", "questionno", "qno", "qnum", "sno", "srno", "no", "number"], -1)
    : -1;
  const colSection = hasHeader ? findCol(["section", "sectionname", "subject", "topic"], -1) : -1;
  const colQ = findCol(questionAliases, 0);
  const colQHi = hasHeader ? findCol(["questionhi", "hindi", "questionhindi"], -1) : -1;
  const colA = findCol(optAAliases, 1);
  const colB = findCol(["optionb", "optb", "option2", "opt2", "choiceb", "choice2", "b"], 2);
  const colC = findCol(["optionc", "optc", "option3", "opt3", "choicec", "choice3", "c"], 3);
  const colD = findCol(["optiond", "optd", "option4", "opt4", "choiced", "choice4", "d"], 4);
  const colE = findCol(["optione", "opte", "option5", "opt5", "choicee", "choice5", "e"], 5);
  const colF = findCol(["optionf", "optf", "option6", "opt6", "choicef", "choice6", "f"], 6);
  const colAns = findCol(
    ["correctoption", "correct", "answer", "correctanswer", "ans", "answerkey", "rightoption", "rightanswer"],
    hasHeader ? -1 : 5
  );
  const colExp = hasHeader
    ? findCol(["explanation", "solution", "sol", "hint", "trick", "shorttrick", "note"], -1)
    : -1;

  if (colQ < 0) {
    return {
      items: [],
      error: "CSV header must include a 'question' column (e.g., questionNumber,question,optionA,optionB,optionC,optionD,optionE,optionF,correctOption).",
    };
  }

  const items: ParsedImportedQuestion[] = [];
  for (const row of dataRows) {
    // Support headerless rows starting with questionNumber (e.g. 1, "Question?", A, B, C, D, Ans)
    const startsWithNumber = !hasHeader && /^\d+$/.test((row[0] || "").trim()) && row.length >= 7;
    const effectiveQCol = startsWithNumber ? 1 : colQ;

    const qMain = (row[effectiveQCol] || "").trim();
    const qHi = colQHi >= 0 ? (row[colQHi] || "").trim() : "";
    const qText = qMain && qHi && qMain !== qHi ? `${qMain}\n${qHi}` : qMain || qHi;
    if (!qText) continue;

    const rawQNoStr = colQNo >= 0 ? row[colQNo] : startsWithNumber ? row[0] : "";
    const parsedQNo = Number(String(rawQNoStr || "").trim());
    const questionNumber =
      Number.isFinite(parsedQNo) && parsedQNo > 0 ? Math.trunc(parsedQNo) : undefined;

    const sectionVal = colSection >= 0 ? (row[colSection] || "").trim() : "";
    let rawOpts: string[];
    let rawCorrect = colAns >= 0 ? row[colAns] : "";

    if (!hasHeader && row.length >= 6 && colSection < 0) {
      // Headerless positional: [questionNumber,] question, A, B, C, D, [E], [F], correct
      const optStart = startsWithNumber ? 2 : 1;
      const lastCell = (row[row.length - 1] || "").trim();
      const lastLooksLikeAns = /^(?:(?:OPT(?:ION)?\s*)?[A-F]|[1-6])$/i.test(lastCell);
      if (row.length >= optStart + 5 && lastLooksLikeAns) {
        rawCorrect = lastCell;
        rawOpts = row.slice(optStart, row.length - 1);
      } else {
        rawOpts = row.slice(optStart, optStart + 4);
        rawCorrect = row[optStart + 4] || "";
      }
    } else {
      rawOpts = [
        colA >= 0 ? row[colA] || "" : "",
        colB >= 0 ? row[colB] || "" : "",
        colC >= 0 ? row[colC] || "" : "",
        colD >= 0 ? row[colD] || "" : "",
        colE >= 0 ? row[colE] || "" : "",
        colF >= 0 ? row[colF] || "" : "",
      ];
    }

    const { options, correctOption } = normalizeOptionsList(rawOpts, rawCorrect);
    const explanation = colExp >= 0 ? (row[colExp] || "").trim() : "";
    items.push({
      questionNumber,
      section: sectionVal || undefined,
      questionText: qText,
      options,
      correctOption,
      explanation,
    });
  }

  if (items.length === 0) {
    return { items: [], error: "No valid question rows found in file." };
  }
  return { items, error: null };
}

function buildSectionDraftsForTest(
  test: MockTest | null,
  existingQuestions: UiQuestionItem[]
): Record<string, QuestionDraftSlot[]> {
  if (!test || !test.sections) return {};

  const drafts: Record<string, QuestionDraftSlot[]> = {};
  const testKey = String(test.dbId ?? test.id);

  for (const sec of test.sections) {
    const savedForSection = existingQuestions.filter(
      (q) => String(q.mockTestId) === testKey && q.sectionName === sec.name
    );

    const count = Math.max(1, Number(sec.questions) || 0);
    drafts[sec.name] = Array.from({ length: count }, (_, idx) => {
      const matched =
        savedForSection.find((q) => q.slotIndex === idx) || savedForSection[idx];
      return {
        slotIndex: idx,
        questionText: matched ? matched.questionEn || matched.questionHi : "",
        options: matched ? [...matched.optionsEn] : ["", "", "", ""],
        correctOption: matched ? matched.correctOption : 0,
        explanation: matched?.explanation || "",
      };
    });
  }

  return drafts;
}

function QuestionFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editParam = searchParams.get("edit");
  const testIdParam = searchParams.get("testId");
  const editId = editParam ? Number(editParam) : null;

  const {
    examCategories,
    testsList,
    uiQuestions,
    saveTestQuestionsBulk,
  } = useAdmin();

  const existingEditQuestion =
    editId !== null ? uiQuestions.find((q) => q.id === editId) || null : null;

  const targetTestKey = existingEditQuestion
    ? String(existingEditQuestion.mockTestId)
    : testIdParam || "";

  const initialTestObj = targetTestKey
    ? testsList.find((t) => String(t.dbId ?? t.id) === String(targetTestKey)) || null
    : null;

  // Strictly user-selected Category & Mock Test (starts empty unless editing/preselected testId)
  const [selectedCategory, setSelectedCategory] = useState(
    () => existingEditQuestion?.categoryCode || initialTestObj?.category || ""
  );
  const [selectedTestKey, setSelectedTestKey] = useState(
    () => (initialTestObj ? String(initialTestObj.dbId ?? initialTestObj.id) : "")
  );

  // Dynamic section drafts & expanded state
  const [sectionDrafts, setSectionDrafts] = useState<Record<string, QuestionDraftSlot[]>>(
    () => buildSectionDraftsForTest(initialTestObj, uiQuestions)
  );
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Import Questions Modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importRawText, setImportRawText] = useState("");
  const [importFileName, setImportFileName] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const importParseResult = useMemo(
    () => parseImportedQuestions(importRawText),
    [importRawText]
  );

  const categoryTests = selectedCategory
    ? testsList.filter((t) => t.category === selectedCategory)
    : [];

  const selectedTest = selectedTestKey
    ? categoryTests.find((t) => String(t.dbId ?? t.id) === selectedTestKey) || null
    : null;

  const testSections = selectedTest?.sections || [];
  const testLanguages = selectedTest?.languages || ["English", "Hindi"];

  const handleCategoryChange = (catCode: string) => {
    setSelectedCategory(catCode);
    setSelectedTestKey("");
    setSectionDrafts({});
    setExpandedSections({});
  };

  const handleMockTestChange = (testKey: string) => {
    setSelectedTestKey(testKey);
    const chosenTest =
      categoryTests.find((t) => String(t.dbId ?? t.id) === testKey) || null;
    setSectionDrafts(buildSectionDraftsForTest(chosenTest, uiQuestions));
    setExpandedSections({});
  };

  const updateSlotQuestion = (
    sectionName: string,
    slotIndex: number,
    value: string
  ) => {
    setSectionDrafts((prev) => ({
      ...prev,
      [sectionName]: (prev[sectionName] || []).map((slot) =>
        slot.slotIndex === slotIndex ? { ...slot, questionText: value } : slot
      ),
    }));
  };

  const updateSlotExplanation = (
    sectionName: string,
    slotIndex: number,
    value: string
  ) => {
    setSectionDrafts((prev) => ({
      ...prev,
      [sectionName]: (prev[sectionName] || []).map((slot) =>
        slot.slotIndex === slotIndex ? { ...slot, explanation: value } : slot
      ),
    }));
  };

  const updateSlotOption = (
    sectionName: string,
    slotIndex: number,
    optionIndex: number,
    value: string
  ) => {
    setSectionDrafts((prev) => ({
      ...prev,
      [sectionName]: (prev[sectionName] || []).map((slot) =>
        slot.slotIndex === slotIndex
          ? {
              ...slot,
              options: slot.options.map((opt, idx) => (idx === optionIndex ? value : opt)),
            }
          : slot
      ),
    }));
  };

  const updateSlotCorrectOption = (
    sectionName: string,
    slotIndex: number,
    correctIdx: number
  ) => {
    setSectionDrafts((prev) => ({
      ...prev,
      [sectionName]: (prev[sectionName] || []).map((slot) =>
        slot.slotIndex === slotIndex ? { ...slot, correctOption: correctIdx } : slot
      ),
    }));
  };

  const addSlotOption = (sectionName: string, slotIndex: number) => {
    setSectionDrafts((prev) => ({
      ...prev,
      [sectionName]: (prev[sectionName] || []).map((slot) => {
        if (slot.slotIndex !== slotIndex || slot.options.length >= MAX_OPTIONS_PER_QUESTION) {
          return slot;
        }
        return { ...slot, options: [...slot.options, ""] };
      }),
    }));
  };

  const removeSlotOption = (sectionName: string, slotIndex: number, optionIndex: number) => {
    setSectionDrafts((prev) => ({
      ...prev,
      [sectionName]: (prev[sectionName] || []).map((slot) => {
        if (slot.slotIndex !== slotIndex || slot.options.length <= 4) {
          return slot;
        }
        const nextOptions = slot.options.filter((_, idx) => idx !== optionIndex);
        let nextCorrect = slot.correctOption;
        if (optionIndex === slot.correctOption) {
          nextCorrect = 0;
        } else if (optionIndex < slot.correctOption) {
          nextCorrect = Math.max(0, slot.correctOption - 1);
        } else if (nextCorrect >= nextOptions.length) {
          nextCorrect = nextOptions.length - 1;
        }
        return { ...slot, options: nextOptions, correctOption: nextCorrect };
      }),
    }));
  };

  const toggleSectionCollapse = (sectionName: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionName]: !prev[sectionName],
    }));
  };

  const isSlotComplete = (slot: QuestionDraftSlot) =>
    slot.questionText.trim().length > 0 && slot.options.every((o) => o.trim().length > 0);

  const isSlotPartiallyFilled = (slot: QuestionDraftSlot) => {
    const hasAny =
      slot.questionText.trim().length > 0 || slot.options.some((o) => o.trim().length > 0);
    return hasAny && !isSlotComplete(slot);
  };

  const openImportModal = () => {
    setImportRawText("");
    setImportFileName("");
    setShowImportModal(true);
  };

  const handleImportFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Please select a .csv file.");
      e.target.value = "";
      return;
    }
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setImportRawText(content);
    };
    reader.readAsText(file, "UTF-8");
    e.target.value = "";
  };

  const downloadSampleCsv = () => {
    const targetTotal = Math.max(1, totalSlots || 10);
    const headerRow = [
      "questionNumber",
      "question",
      "optionA",
      "optionB",
      "optionC",
      "optionD",
      "optionE",
      "optionF",
      "correctOption",
      "explanation",
    ];
    const numberedRows = Array.from({ length: targetTotal }, (_, idx) => [
      String(idx + 1),
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);
    const rows = [headerRow, ...numberedRows];
    const csvContent = rows
      .map((cols) =>
        cols
          .map((c) => `"${String(c).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    const titleSlug = (selectedTest?.title || "mock-test")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${titleSlug || "mock-test"}-${targetTotal}qs-template.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Downloaded ${targetTotal}-question CSV template for this Mock Test.`);
  };

  const handleApplyImport = () => {
    if (!selectedTest || testSections.length === 0) {
      toast.error("Please select an Exam Category and Mock Test first.");
      return;
    }
    if (importParseResult.error) {
      toast.error(importParseResult.error);
      return;
    }
    if (importParseResult.items.length === 0) {
      toast.error("Please choose a CSV file with questions first.");
      return;
    }

    const nextDrafts: Record<string, QuestionDraftSlot[]> = {};
    for (const sec of testSections) {
      nextDrafts[sec.name] = (sectionDrafts[sec.name] || []).map((s) => ({
        ...s,
        options: [...s.options],
      }));
    }

    const findMatchingSectionName = (hint?: string): string | null => {
      if (!hint) return null;
      const lowerHint = hint.toLowerCase().trim();
      const exact = testSections.find((s) => s.name.toLowerCase().trim() === lowerHint);
      if (exact) return exact.name;
      const partial = testSections.find(
        (s) =>
          s.name.toLowerCase().includes(lowerHint) ||
          lowerHint.includes(s.name.toLowerCase())
      );
      return partial ? partial.name : null;
    };

    let importedCount = 0;
    let skippedOverflowCount = 0;
    const importedSectionNames = new Set<string>();

    // Ordered global slot mapping (Q1..QtotalSlots across sections)
    const globalSlotRefs: { secName: string; slotIndex: number }[] = [];
    for (const sec of testSections) {
      const slots = nextDrafts[sec.name] || [];
      for (let i = 0; i < slots.length; i++) {
        globalSlotRefs.push({ secName: sec.name, slotIndex: i });
      }
    }

    const writeToSlot = (
      secName: string,
      slotIdx: number,
      item: ParsedImportedQuestion
    ): boolean => {
      const slots = nextDrafts[secName];
      if (!slots || slotIdx < 0 || slotIdx >= slots.length) return false;
      if (slots[slotIdx].questionText.trim()) return false;

      slots[slotIdx] = {
        slotIndex: slotIdx,
        questionText: item.questionText,
        options: [...item.options],
        correctOption: item.correctOption,
        explanation: item.explanation || "",
      };
      importedSectionNames.add(secName);
      importedCount++;
      return true;
    };

    const placeIntoSection = (secName: string, item: ParsedImportedQuestion): boolean => {
      const slots = nextDrafts[secName];
      if (!slots || slots.length === 0) return false;

      const targetIdx = slots.findIndex((s) => !s.questionText.trim());
      if (targetIdx < 0) return false;

      return writeToSlot(secName, targetIdx, item);
    };

    const orderedItems = [...importParseResult.items].sort((a, b) => {
      if (a.questionNumber !== undefined && b.questionNumber !== undefined) {
        return a.questionNumber - b.questionNumber;
      }
      return 0;
    });

    for (const item of orderedItems) {
      const hintedSection = findMatchingSectionName(item.section);
      if (hintedSection && placeIntoSection(hintedSection, item)) {
        continue;
      }

      // If questionNumber maps cleanly to an empty global slot, paste directly there
      if (
        !item.section &&
        item.questionNumber !== undefined &&
        item.questionNumber >= 1 &&
        item.questionNumber <= globalSlotRefs.length
      ) {
        const ref = globalSlotRefs[item.questionNumber - 1];
        if (writeToSlot(ref.secName, ref.slotIndex, item)) {
          continue;
        }
      }

      // Auto-assign to the first section that has an empty slot
      let placed = false;
      for (const sec of testSections) {
        if (placeIntoSection(sec.name, item)) {
          placed = true;
          break;
        }
      }
      if (!placed) {
        skippedOverflowCount++;
      }
    }

    if (importedCount === 0) {
      toast.error("No empty question slots remaining across sections.");
      return;
    }

    setSectionDrafts(nextDrafts);
    if (importedSectionNames.size > 0) {
      setExpandedSections((prev) => {
        const updated = { ...prev };
        importedSectionNames.forEach((secName) => {
          updated[secName] = true;
        });
        return updated;
      });
    }

    setShowImportModal(false);
    setImportRawText("");
    setImportFileName("");

    if (skippedOverflowCount > 0) {
      toast.success(
        `Imported ${importedCount} question(s). ${skippedOverflowCount} row(s) skipped (section capacity full).`
      );
    } else {
      toast.success(
        `Imported ${importedCount} question(s) into ${importedSectionNames.size} section(s). Click Save Questions when ready!`
      );
    }
  };

  // Live totals
  const totalSlots = testSections.reduce((sum, s) => sum + (Number(s.questions) || 0), 0);
  const totalFilledSlots = testSections.reduce((sum, sec) => {
    const slots = sectionDrafts[sec.name] || [];
    return sum + slots.filter(isSlotComplete).length;
  }, 0);

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!selectedCategory) {
      toast.error("Please select an Exam Category first.");
      return;
    }
    if (!selectedTest) {
      toast.error("Please select a Mock Test.");
      return;
    }

    // Check for half-filled questions
    for (const sec of testSections) {
      const slots = sectionDrafts[sec.name] || [];
      const partialSlot = slots.find(isSlotPartiallyFilled);
      if (partialSlot) {
        toast.error(
          `In "${sec.name}" Q${partialSlot.slotIndex + 1}, please complete both question and all options (or clear it).`
        );
        return;
      }
    }

    const perQuestionMarks = computePerQuestionMarks(
      selectedTest.totalMarks,
      totalSlots || selectedTest.questions
    );
    const perQuestionNegative = parseNegativeMarksValue(selectedTest.negativeMarking);

    const itemsToSave: UiQuestionInput[] = [];
    for (const sec of testSections) {
      const slots = sectionDrafts[sec.name] || [];
      for (const slot of slots) {
        if (!isSlotComplete(slot)) continue;
        itemsToSave.push({
          slotIndex: slot.slotIndex,
          categoryCode: selectedCategory,
          mockTestId: selectedTest.dbId ?? selectedTest.id,
          mockTestTitle: selectedTest.title,
          sectionName: sec.name,
          languages: [...testLanguages],
          questionEn: slot.questionText.trim(),
          questionHi: "",
          optionsEn: slot.options.map((o) => o.trim()),
          optionsHi: slot.options.map(() => ""),
          correctOption: slot.correctOption,
          marks: perQuestionMarks,
          negativeMarks: perQuestionNegative,
          explanation: slot.explanation.trim(),
        });
      }
    }

    if (itemsToSave.length === 0) {
      toast.error("Please fill at least one question before saving.");
      return;
    }

    setIsSaving(true);
    try {
      const savedCount = await saveTestQuestionsBulk(
        selectedTest.dbId ?? selectedTest.id,
        itemsToSave
      );
      toast.success(
        `Saved ${savedCount} question(s) for "${selectedTest.title}" to database!`
      );
      router.push("/admin/dashboard/questions");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save questions to database."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-5 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/dashboard/questions"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-red-600 transition mb-2"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
            </svg>
            <span>Back to Question Bank</span>
          </Link>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {existingEditQuestion
              ? `Manage Questions — ${existingEditQuestion.mockTestTitle}`
              : "Add Questions to Mock Test"}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Select Exam Category and Mock Test to automatically load all sections and their question fields below.
          </p>
        </div>

        {selectedTest && (
          <div className="px-3.5 py-2 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700 shadow-2xs self-start sm:self-auto">
            Filled Questions:{" "}
            <span className="text-red-600 font-black">
              {totalFilledSlots} / {totalSlots}
            </span>
          </div>
        )}
      </div>

      {/* Form Body */}
      <form onSubmit={handleSaveAll} className="space-y-6 text-xs">
        {/* Card 1: Exam Category & Mock Test Selector (NO Section Dropdown) */}
        <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-600"></span>
              <h2 className="text-sm font-black text-slate-900">
                1. Select Exam Category &amp; Mock Test
              </h2>
            </div>
            {selectedTest && (
              <span className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded">
                Languages: {testLanguages.join(" / ")}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">
                Exam Category *
              </label>
              <select
                required
                value={selectedCategory}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full p-2.5 rounded-md border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:border-red-500 font-medium cursor-pointer"
              >
                <option value="">-- Select Exam Category --</option>
                {examCategories.map((cat) => (
                  <option key={cat.id} value={cat.code}>
                    {cat.code} ({cat.name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1.5">
                Mock Test *
              </label>
              <select
                required
                disabled={!selectedCategory}
                value={selectedTestKey}
                onChange={(e) => handleMockTestChange(e.target.value)}
                className="w-full p-2.5 rounded-md border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:border-red-500 font-medium cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <option value="">
                  {!selectedCategory
                    ? "-- Select Exam Category First --"
                    : categoryTests.length === 0
                      ? `No Mock Tests in ${selectedCategory}`
                      : "-- Select Mock Test --"}
                </option>
                {categoryTests.map((t) => (
                  <option key={t.dbId ?? t.id} value={String(t.dbId ?? t.id)}>
                    {t.title} ({t.questions} Qs &bull; {t.sections?.length || 0} Sections)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedTest && (() => {
            const negStatus = getNegativeMarkingStatus(selectedTest.negativeMarking);
            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
                <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Target Exam
                  </span>
                  <span className="font-bold text-slate-900 block mt-0.5 truncate">
                    {selectedTest.examName}
                  </span>
                </div>
                <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Sections Opened
                  </span>
                  <span className="font-bold text-slate-900 block mt-0.5">
                    {testSections.length} Section{testSections.length !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Total Question Fields
                  </span>
                  <span className="font-bold text-red-600 block mt-0.5">
                    {totalSlots} Qs ({selectedTest.durationMinutes} Mins)
                  </span>
                </div>
                <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Total Marks
                  </span>
                  <span className="font-bold text-slate-900 block mt-0.5">
                    {selectedTest.totalMarks} Marks
                  </span>
                </div>
                <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Negative Marking
                  </span>
                  <span
                    className={`font-bold block mt-0.5 truncate ${
                      negStatus.hasNegative ? "text-red-600" : "text-emerald-700"
                    }`}
                  >
                    {negStatus.label}
                  </span>
                </div>
                <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Access Tier
                  </span>
                  <span className="font-bold text-slate-900 block mt-0.5">
                    {selectedTest.isFree ? "Free Starter" : "Pro Pass"}
                  </span>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Dynamic Sections & Question Fields (Opens automatically when Category & Mock Test are selected) */}
        {!selectedTest ? (
          <div className="bg-white rounded-lg p-10 border border-dashed border-slate-300 text-center space-y-1.5">
            <div className="font-bold text-slate-700 text-sm">
              Select Exam Category and Mock Test Above
            </div>
            <p className="text-xs text-slate-400">
              All configured sections and exact question input fields for that mock test will automatically open here.
            </p>
          </div>
        ) : testSections.length === 0 ? (
          <div className="bg-white rounded-lg p-8 border border-slate-200 text-center text-slate-500">
            No sections found for this mock test. Please edit the mock test first to add sections.
          </div>
        ) : (
          <div className="space-y-5">
            {testSections.map((sec, secIdx) => {
              const slots = sectionDrafts[sec.name] || [];
              const filledInSection = slots.filter(isSlotComplete).length;
              const isCollapsed = !expandedSections[sec.name];

              return (
                <div
                  key={sec.id}
                  className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden"
                >
                  {/* Section Card Header */}
                  <div className="w-full px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleSectionCollapse(sec.name)}
                      className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <span className="px-2.5 py-1 rounded bg-red-600 text-white font-black text-[11px] shrink-0">
                        Section {secIdx + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-black text-slate-900 truncate">{sec.name}</h3>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {sec.questions} Questions &bull; {sec.durationMinutes} Minutes
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {secIdx === 0 && (
                        <button
                          type="button"
                          onClick={openImportModal}
                          className="px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-700 active:scale-95 text-white text-[11px] font-bold shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2.2}
                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                            />
                          </svg>
                          <span>Import CSV</span>
                        </button>
                      )}

                      <span
                        className={`px-2.5 py-1 rounded text-[11px] font-bold border ${
                          filledInSection === sec.questions
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-white text-slate-700 border-slate-200"
                        }`}
                      >
                        {filledInSection} / {sec.questions} Filled
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSectionCollapse(sec.name)}
                        aria-label={`Toggle ${sec.name}`}
                        className="p-1 rounded hover:bg-slate-200/70 text-slate-500 transition cursor-pointer"
                      >
                        <svg
                          className={`w-4 h-4 transition-transform ${
                            isCollapsed ? "" : "rotate-180"
                          }`}
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Dynamic Question Input Fields for this Section */}
                  {!isCollapsed && (
                    <div className="p-4 sm:p-5 space-y-4">
                      {slots.map((slot) => {
                        const complete = isSlotComplete(slot);
                        return (
                          <div
                            key={`${sec.id}-slot-${slot.slotIndex}`}
                            className={`p-4 rounded-md border space-y-3 transition ${
                              complete
                                ? "bg-emerald-50/20 border-emerald-200"
                                : "bg-slate-50/50 border-slate-200"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded font-black text-[11px] ${
                                    complete
                                      ? "bg-emerald-600 text-white"
                                      : "bg-red-100 text-red-700"
                                  }`}
                                >
                                  Q{slot.slotIndex + 1}
                                </span>
                                <span className="font-bold text-slate-700">
                                  Question {slot.slotIndex + 1} ({testLanguages.join(" / ")})
                                </span>
                              </div>

                              <div className="flex items-center gap-2.5">
                                <span className="text-[11px] font-bold text-slate-500">
                                  Correct:{" "}
                                  <strong className="text-emerald-700">
                                    Option {getOptionLabel(slot.correctOption)}
                                  </strong>
                                </span>
                                {slot.options.length < MAX_OPTIONS_PER_QUESTION && (
                                  <button
                                    type="button"
                                    onClick={() => addSlotOption(sec.name, slot.slotIndex)}
                                    className="px-2 py-0.5 rounded border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-[10px] transition cursor-pointer"
                                  >
                                    + Add Option {getOptionLabel(slot.options.length)}
                                  </button>
                                )}
                              </div>
                            </div>

                            <textarea
                              rows={2}
                              value={slot.questionText}
                              onChange={(e) =>
                                updateSlotQuestion(sec.name, slot.slotIndex, e.target.value)
                              }
                              placeholder={`Enter Q${slot.slotIndex + 1} statement for ${sec.name} (English / Hindi)...`}
                              className="w-full p-2.5 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-red-500 font-medium leading-relaxed"
                            />

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                              {slot.options.map((optValue, optIdx) => {
                                const label = getOptionLabel(optIdx);
                                const isCorrect = slot.correctOption === optIdx;
                                const isRemovable = optIdx >= 4 && slot.options.length > 4;
                                return (
                                  <div key={`${slot.slotIndex}-opt-${label}`} className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateSlotCorrectOption(
                                          sec.name,
                                          slot.slotIndex,
                                          optIdx
                                        )
                                      }
                                      title={`Mark Option ${label} as Correct`}
                                      className={`w-7 h-7 rounded flex items-center justify-center font-black text-[11px] shrink-0 transition cursor-pointer ${
                                        isCorrect
                                          ? "bg-emerald-600 text-white shadow-2xs"
                                          : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                                      }`}
                                    >
                                      {label}
                                    </button>
                                    <input
                                      type="text"
                                      value={optValue}
                                      onChange={(e) =>
                                        updateSlotOption(
                                          sec.name,
                                          slot.slotIndex,
                                          optIdx,
                                          e.target.value
                                        )
                                      }
                                      placeholder={`Option ${label}`}
                                      className={`w-full p-2 rounded border bg-white focus:outline-none font-medium ${
                                        isCorrect
                                          ? "border-emerald-400 focus:border-emerald-600"
                                          : "border-slate-200 focus:border-red-500"
                                      }`}
                                    />
                                    {isRemovable && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removeSlotOption(sec.name, slot.slotIndex, optIdx)
                                        }
                                        title={`Remove Option ${label}`}
                                        className="w-6 h-6 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 font-bold flex items-center justify-center shrink-0 transition cursor-pointer"
                                      >
                                        &times;
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <input
                              type="text"
                              value={slot.explanation}
                              onChange={(e) =>
                                updateSlotExplanation(
                                  sec.name,
                                  slot.slotIndex,
                                  e.target.value
                                )
                              }
                              placeholder="Optional solution explanation / short trick (shown to students after submission)..."
                              className="w-full p-2 rounded border border-slate-200 bg-white focus:outline-none focus:border-red-500 text-slate-700 font-medium"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Sticky Bottom Action Bar */}
            <div className="sticky bottom-4 z-20 bg-white/95 backdrop-blur-sm rounded-lg p-4 border border-red-200 shadow-lg flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 font-medium">
                Ready to save{" "}
                <strong className="text-red-600 font-black">
                  {totalFilledSlots} / {totalSlots}
                </strong>{" "}
                filled questions across{" "}
                <strong className="text-slate-900">{testSections.length} sections</strong>{" "}
                <span className="text-slate-400 hidden sm:inline">
                  (Click A/B/C/D badge next to any option to set correct answer)
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <Link
                  href="/admin/dashboard/questions"
                  className="px-4 py-2 rounded-md border border-slate-200 bg-white text-slate-600 font-bold hover:bg-slate-50"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-md bg-red-600 hover:bg-red-700 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold cursor-pointer shadow-xs transition"
                >
                  {isSaving ? "Saving to Database..." : `Save Questions (${totalFilledSlots})`}
                </button>
              </div>
            </div>
          </div>
        )}
      </form>

      {/* Simple CSV Import Modal */}
      {showImportModal && selectedTest && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-lg shadow-xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-red-600 shrink-0"></span>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-slate-900">
                    Import Questions (CSV)
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {selectedTest.title} &bull; {testSections.length} Sections &bull; {totalSlots} Questions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                aria-label="Close Import Modal"
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 font-bold text-lg flex items-center justify-center transition cursor-pointer shrink-0"
              >
                &times;
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs">
              {/* Compact Section Range Chips */}
              <div className="flex flex-wrap gap-1.5">
                {testSections.reduce<
                  { name: string; start: number; end: number }[]
                >((acc, sec) => {
                  const prevEnd = acc.length > 0 ? acc[acc.length - 1].end : 0;
                  const qCount = Math.max(1, Number(sec.questions) || 0);
                  acc.push({
                    name: sec.name,
                    start: prevEnd + 1,
                    end: prevEnd + qCount,
                  });
                  return acc;
                }, []).map((range, idx) => (
                  <span
                    key={`guide-${idx}`}
                    className="px-2.5 py-1 rounded bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700"
                  >
                    S{idx + 1}: <strong className="text-red-600">Q{range.start}&ndash;Q{range.end}</strong>
                  </span>
                ))}
              </div>

              {/* Simple CSV File Picker */}
              <div className="p-5 rounded-md border border-dashed border-red-200 bg-red-50/20 text-center space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  onChange={handleImportFileUpload}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold transition inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.2}
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                      />
                    </svg>
                    <span>{importFileName ? "Change CSV File" : "Select CSV File"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={downloadSampleCsv}
                    className="px-3.5 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold transition cursor-pointer"
                  >
                    Download Template ({totalSlots} Qs)
                  </button>
                </div>

                {importFileName ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-white border border-slate-200 text-[11px] font-bold text-slate-700">
                    <span className="truncate max-w-xs">{importFileName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setImportFileName("");
                        setImportRawText("");
                      }}
                      title="Remove selected file"
                      className="text-slate-400 hover:text-red-600 font-black cursor-pointer"
                    >
                      &times;
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Columns: <span className="font-mono text-slate-500">questionNumber, question, optionA&ndash;optionF, correctOption</span>
                  </p>
                )}
              </div>

              {/* Validation / Status Banner */}
              {importRawText.trim() && (
                <div
                  className={`p-3 rounded-md border ${
                    importParseResult.error
                      ? "bg-red-50 border-red-200 text-red-700"
                      : "bg-emerald-50/70 border-emerald-200 text-slate-800"
                  }`}
                >
                  {importParseResult.error ? (
                    <p className="font-bold text-[11px]">{importParseResult.error}</p>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-[11px] text-emerald-700">
                          Ready to paste {importParseResult.items.length} question(s) into fields below
                        </span>
                      </div>
                      <div className="space-y-1.5 max-h-32 overflow-y-auto">
                        {importParseResult.items.slice(0, 3).map((item, idx) => (
                          <div
                            key={`preview-${idx}`}
                            className="p-2 rounded bg-white border border-slate-200 flex items-center justify-between gap-2"
                          >
                            <p className="font-bold text-slate-900 truncate min-w-0">
                              Q{item.questionNumber ?? idx + 1}. {item.questionText}
                            </p>
                            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-black text-[10px] shrink-0">
                              {item.options.length} Opts &bull; {getOptionLabel(item.correctOption)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 rounded-md border border-slate-200 bg-white text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyImport}
                disabled={Boolean(importParseResult.error) || importParseResult.items.length === 0}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold shadow-xs transition cursor-pointer"
              >
                {importParseResult.items.length > 0
                  ? `Import ${importParseResult.items.length} Questions`
                  : "Import"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function QuestionFormLoader() {
  const searchParams = useSearchParams();
  const editParam = searchParams.get("edit");
  const testIdParam = searchParams.get("testId");
  const editId = editParam ? Number(editParam) : null;
  const { testsLoading, questionsLoading } = useAdmin();

  if ((editId !== null || Boolean(testIdParam)) && (testsLoading || questionsLoading)) {
    return (
      <div className="p-5 sm:p-6 lg:p-8 text-xs text-slate-500 font-bold">
        Loading saved question data from database...
      </div>
    );
  }

  return (
    <QuestionFormContent
      key={editId !== null ? `edit-${editId}` : testIdParam ? `test-${testIdParam}` : "new"}
    />
  );
}

export default function AdminNewQuestionPage() {
  return (
    <Suspense
      fallback={
        <div className="p-5 sm:p-6 lg:p-8 text-xs text-slate-400">
          Loading Question Authoring Form...
        </div>
      }
    >
      <QuestionFormLoader />
    </Suspense>
  );
}
