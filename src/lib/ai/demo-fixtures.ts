import type { CaseSummary, Extraction } from "./schemas";
import type { SummaryInputFact } from "./claude";

// De-identified sample case used when ANTHROPIC_API_KEY is not set.
// Lets you click through the full flow for a demo without any API cost.

export const DEMO_EXTRACTION: Extraction = {
  document_type: "prescription",
  handwritten: true,
  title: "Handwritten oncology prescription (demo sample)",
  report_date: "2026-08-14",
  institution: "Demo Hospital, Chattogram",
  facts: [
    { category: "demographics", label: "Age", value: "39 years", date: null, source_quote: "Age: 39 Y", page: 1, confidence: 0.98, alternative_readings: [], source_kind: "primary_report" },
    { category: "diagnosis", label: "Primary diagnosis", value: "Left breast carcinoma, triple-negative", date: "2026-02-03", source_quote: "Ca left breast (TNBC)", page: 1, confidence: 0.95, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "histology", label: "Histology", value: "Invasive ductal carcinoma, NST", date: "2026-02-03", source_quote: "Invasive ductal carcinoma, NST", page: 1, confidence: 0.96, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "histology", label: "Grade", value: "2", date: "2026-02-03", source_quote: "Grade II", page: 1, confidence: 0.94, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "biomarker", label: "ER", value: "Negative", date: "2026-02-03", source_quote: "ER: Negative (0%)", page: 1, confidence: 0.97, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "biomarker", label: "PR", value: "Negative", date: "2026-02-03", source_quote: "PR: Negative (0%)", page: 1, confidence: 0.97, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "biomarker", label: "HER2", value: "0", date: "2026-02-03", source_quote: "HER2/neu: Score 0", page: 1, confidence: 0.95, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "biomarker", label: "Ki-67", value: "70%", date: "2026-02-03", source_quote: "Ki-67: 70%", page: 1, confidence: 0.93, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "biomarker", label: "BRCA1", value: "Mutated (by IHC)", date: "2026-02-20", source_quote: "BRCA1 (IHC): loss of expression", page: 1, confidence: 0.8, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "staging", label: "Clinical stage", value: "cT2 N0-1 M0", date: "2026-02-10", source_quote: "cT2 N0-1 M0", page: 1, confidence: 0.88, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "chemotherapy", label: "AC", value: "Doxorubicin + cyclophosphamide x4 cycles", date: "2026-03-01", source_quote: "AC x 4 cycles", page: 1, confidence: 0.9, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "chemotherapy", label: "Docetaxel + carboplatin", value: "x4 cycles", date: "2026-05-10", source_quote: "Docetaxel + Carboplatin x 4", page: 1, confidence: 0.9, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "surgery", label: "Surgery", value: "Breast-conserving surgery + axillary clearance", date: "2026-08-02", source_quote: "BCS with ALND", page: 1, confidence: 0.92, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "response", label: "Pathological response", value: "pCR (ypT0 ypN0), 0/10 nodes, margins clear", date: "2026-08-14", source_quote: "No residual invasive carcinoma. 0/10 LN. Margins free.", page: 1, confidence: 0.95, alternative_readings: [], source_kind: "noted_on_prescription" },
    { category: "radiotherapy", label: "Whole breast RT", value: "40.05 Gy / 15 fractions", date: "2026-09-15", source_quote: "40.05 Gy/15#", page: 2, confidence: 0.93, alternative_readings: [], source_kind: "primary_report" },
    { category: "radiotherapy", label: "Boost", value: "10 cGy / 4 fractions", date: "2026-09-15", source_quote: "Boost 10 cGy/4#", page: 2, confidence: 0.55, alternative_readings: ["1000 cGy/4#"], source_kind: "primary_report" },
    { category: "radiotherapy", label: "RT fields", value: "Breast + supraclavicular + axilla", date: "2026-09-15", source_quote: "Fields: breast, SCF, axilla", page: 2, confidence: 0.85, alternative_readings: [], source_kind: "primary_report" },
    { category: "family_history", label: "Mother", value: "Liver cancer", date: null, source_quote: "Mother: Ca liver", page: 2, confidence: 0.8, alternative_readings: [], source_kind: "primary_report" },
  ],
  legibility_issues: ["Boost dose line: '10 cGy' could also read '1000 cGy'. Check the original."],
};

export function demoSummary(facts: SummaryInputFact[]): CaseSummary {
  const ref = (label: string) => facts.filter((f) => f.label === label).map((f) => f.ref);
  return {
    one_liner: "39F, left breast TNBC (IDC grade 2, Ki-67 70%), cT2 N0-1 M0, pCR after neoadjuvant chemo and BCS, now in adjuvant RT planning.",
    diagnosis: {
      primary_site: "Left breast",
      histology: "Invasive ductal carcinoma, NST",
      grade: "2",
      stage: "cT2 N0-1 M0",
      biomarkers: [
        { name: "ER", result: "Negative", fact_refs: ref("ER") },
        { name: "PR", result: "Negative", fact_refs: ref("PR") },
        { name: "HER2", result: "0", fact_refs: ref("HER2") },
        { name: "Ki-67", result: "70%", fact_refs: ref("Ki-67") },
        { name: "BRCA1", result: "Reported mutated (IHC only)", fact_refs: ref("BRCA1") },
      ],
      fact_refs: [...ref("Primary diagnosis"), ...ref("Histology"), ...ref("Clinical stage")],
    },
    treatment_history: [
      { date: "2026-03", modality: "chemotherapy", details: "AC x4", fact_refs: ref("AC") },
      { date: "2026-05", modality: "chemotherapy", details: "Docetaxel + carboplatin x4", fact_refs: ref("Docetaxel + carboplatin") },
      { date: "2026-08", modality: "surgery", details: "BCS + axillary clearance", fact_refs: ref("Surgery") },
      { date: "2026-09", modality: "radiotherapy", details: "Planned: 40.05 Gy/15# whole breast + boost, nodal fields", fact_refs: [...ref("Whole breast RT"), ...ref("Boost"), ...ref("RT fields")] },
    ],
    response_and_status: "Pathological complete response: no residual invasive disease, 0/10 nodes, clear margins. Awaiting adjuvant RT.",
    timeline: [
      { date: "2026-02-03", event: "Diagnosis: left breast TNBC on core biopsy", fact_refs: ref("Primary diagnosis") },
      { date: "2026-03-01", event: "Started AC x4", fact_refs: ref("AC") },
      { date: "2026-05-10", event: "Started docetaxel + carboplatin x4", fact_refs: ref("Docetaxel + carboplatin") },
      { date: "2026-08-02", event: "BCS + axillary clearance", fact_refs: ref("Surgery") },
      { date: "2026-08-14", event: "Pathology: pCR, 0/10 nodes", fact_refs: ref("Pathological response") },
      { date: "2026-09-15", event: "RT plan issued", fact_refs: ref("Whole breast RT") },
    ],
    flags: [
      { severity: "high", type: "possible_error", message: "Boost read as 10 cGy in 4 fractions, far below any therapeutic boost. Handwritten, with an alternative reading of 1000 cGy. Check the original: misread or writing error. Confirm before treatment starts.", fact_refs: ref("Boost") },
      { severity: "medium", type: "missing_information", message: "BRCA1 status comes from IHC only. No germline genetic test is documented.", fact_refs: ref("BRCA1") },
      { severity: "medium", type: "review_point", message: "Axilla included in RT fields after full axillary clearance with 0/10 nodes. Worth confirming the indication given lymphedema risk.", fact_refs: [...ref("RT fields"), ...ref("Pathological response")] },
      { severity: "medium", type: "missing_information", message: "Histology, receptor status and pathological response are only noted on the prescription. Original HPE and IHC reports are not on file.", fact_refs: [...ref("Histology"), ...ref("ER"), ...ref("Pathological response")] },
      { severity: "low", type: "missing_information", message: "Mother's 'liver cancer' is unspecified (primary vs metastatic). Relevant to family history assessment.", fact_refs: ref("Mother") },
    ],
    questions_for_team: [
      "Was nodal involvement before chemo confirmed by biopsy?",
      "Has germline BRCA testing been arranged?",
    ],
  };
}
