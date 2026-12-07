export type Patient = {
  id: string;
  mrn: string | null;
  full_name: string;
  dob: string | null;
  sex: "female" | "male" | "other" | null;
  phone: string | null;
  notes: string | null;
  created_at: string;
};

export type DocumentStatus = "uploaded" | "processing" | "needs_review" | "approved" | "failed";

export type DocumentRow = {
  id: string;
  patient_id: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  status: DocumentStatus;
  document_type: string | null;
  title: string | null;
  report_date: string | null;
  institution: string | null;
  legibility_issues: string[];
  handwritten: boolean;
  model: string | null;
  error: string | null;
  created_at: string;
};

export type Fact = {
  id: string;
  document_id: string;
  patient_id: string;
  category: string;
  label: string;
  value: string;
  fact_date: string | null;
  source_quote: string | null;
  page: number | null;
  confidence: number | null;
  verified: boolean;
  edited: boolean;
  alternative_readings: string[];
  source_kind: "primary_report" | "noted_on_prescription";
};

export type SummaryRow = {
  id: string;
  patient_id: string;
  content: import("./ai/schemas").CaseSummary;
  model: string;
  prompt_version: string;
  fact_count: number;
  created_at: string;
};
