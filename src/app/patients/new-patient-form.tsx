"use client";

import { useActionState } from "react";
import { createPatient } from "../actions";

export function NewPatientForm() {
  const [state, action, pending] = useActionState(createPatient, null);

  return (
    <form action={action} className="mt-4 space-y-3 text-sm">
      <label className="block">
        <span className="font-medium">Full name *</span>
        <input name="full_name" required className="input mt-1" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="font-medium">MRN / Reg. no</span>
          <input name="mrn" className="input mt-1" />
        </label>
        <label className="block">
          <span className="font-medium">Sex</span>
          <select name="sex" className="input mt-1" defaultValue="">
            <option value="">-</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="block">
          <span className="font-medium">Date of birth</span>
          <input name="dob" type="date" className="input mt-1" />
        </label>
        <label className="block">
          <span className="font-medium">Phone</span>
          <input name="phone" type="tel" className="input mt-1" />
        </label>
      </div>
      {state?.error && <p className="text-red-600">{state.error}</p>}
      <button disabled={pending} className="btn-primary w-full">
        {pending ? "Saving…" : "Add patient"}
      </button>
    </form>
  );
}
