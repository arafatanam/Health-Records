"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { registerDocument } from "@/app/actions";

// HEIC is left out on purpose: iPhones convert to JPEG on upload when HEIC is not accepted.
const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

const MAX_EDGE = 2400;

/** Shrinks phone photos in the browser: faster upload, under the 5 MB API image limit. */
async function prepareFile(file: File): Promise<File> {
  if (file.type === "application/pdf") return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process image"))), "image/jpeg", 0.9),
  );
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

export function UploadReport({ patientId, doctorId }: { patientId: string; doctorId: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = status !== null;

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    const supabase = createClient();

    for (const [i, file] of [...files].entries()) {
      const label = files.length > 1 ? ` (${i + 1}/${files.length})` : "";
      if (!ACCEPTED.includes(file.type)) {
        setError(`${file.name}: use a photo (JPG, PNG, WebP) or a PDF.`);
        continue;
      }
      try {
        setStatus(`Preparing ${file.name}${label}…`);
        const ready = await prepareFile(file);
        if (ready.size > 20 * 1024 * 1024) throw new Error("file is over 20 MB");

        setStatus(`Uploading ${file.name}${label}…`);
        const safeName = ready.name.replace(/[^\w.\-]+/g, "_");
        const path = `${doctorId}/${patientId}/${crypto.randomUUID()}-${safeName}`;
        const { error: upErr } = await supabase.storage.from("reports").upload(path, ready, { contentType: ready.type });
        if (upErr) throw upErr;

        setStatus(`Reading ${file.name}${label}. This takes 10 to 40 seconds…`);
        await registerDocument({ patientId, filePath: path, fileName: file.name, mimeType: ready.type });
      } catch (e) {
        setError(`${file.name}: ${e instanceof Error ? e.message : "upload failed"}`);
      }
    }
    setStatus(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="card border-dashed p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">Add reports</p>
          <p className="text-xs text-slate-500">
            Photo or PDF. For handwriting: lay the page flat, use good light, fit the whole page, no flash glare.
          </p>
        </div>
        <label className={`btn-primary cursor-pointer ${busy ? "pointer-events-none opacity-50" : ""}`}>
          {busy ? "Working…" : "Upload or take photo"}
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPTED.join(",")}
            className="sr-only"
            disabled={busy}
            onChange={(e) => handleFiles(e.target.files)}
          />
        </label>
      </div>
      {status && <p className="mt-3 animate-pulse text-sm text-teal-700">{status}</p>}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
