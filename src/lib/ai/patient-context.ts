import "server-only";

import {
  fhirFetch,
  type AuthCredentials,
  type FhirResult,
} from "@/lib/fhir/client";
import { FHIR_ENDPOINTS } from "@/lib/fhir/constants";
import { getBundleResources } from "@/lib/fhir/bundle";
import type {
  FhirPatient,
  FhirCondition,
  FhirAllergyIntolerance,
  FhirMedicationRequest,
  FhirObservation,
  FhirImmunization,
  FhirDiagnosticReport,
  FhirBundle,
  FhirCodeableConcept,
} from "@/types/fhir";

// ---- Helpers ----

/** Extract display text from a FHIR CodeableConcept. */
function conceptText(concept?: FhirCodeableConcept): string {
  return concept?.text ?? concept?.coding?.[0]?.display ?? "\u2014";
}

function unwrap<T>(result: FhirResult<T>): T | null {
  return result.ok ? result.data : null;
}

// ---- Formatters ----

function formatPatient(patient: FhirPatient): string {
  const name =
    patient.name?.[0]?.text ??
    ([
      ...(patient.name?.[0]?.given ?? []),
      patient.name?.[0]?.family ?? "",
    ].join(" ") ||
    "Unknown");

  const lines = [`Name: ${name}`];
  if (patient.birthDate) lines.push(`Date of Birth: ${patient.birthDate}`);
  if (patient.gender)
    lines.push(
      `Gender: ${patient.gender.charAt(0).toUpperCase() + patient.gender.slice(1)}`,
    );

  const phone = patient.telecom?.find((t) => t.system === "phone")?.value;
  const email = patient.telecom?.find((t) => t.system === "email")?.value;
  if (phone) lines.push(`Phone: ${phone}`);
  if (email) lines.push(`Email: ${email}`);

  const addr = patient.address?.[0];
  if (addr) {
    const parts = [
      ...(addr.line ?? []),
      addr.city,
      addr.state,
      addr.postalCode,
    ].filter(Boolean);
    if (parts.length) lines.push(`Address: ${parts.join(", ")}`);
  }

  if (patient.maritalStatus)
    lines.push(`Marital Status: ${conceptText(patient.maritalStatus)}`);

  return lines.join("\n");
}

function formatConditions(conditions: FhirCondition[]): string {
  if (!conditions.length) return "No conditions on record.";
  return conditions
    .map((c) => {
      const parts = [
        `- ${conceptText(c.code)}`,
        c.clinicalStatus
          ? `(${conceptText(c.clinicalStatus)})`
          : null,
        c.severity ? `severity: ${conceptText(c.severity)}` : null,
        c.onsetDateTime ? `onset: ${c.onsetDateTime}` : null,
      ];
      return parts.filter(Boolean).join(" ");
    })
    .join("\n");
}

function formatAllergies(allergies: FhirAllergyIntolerance[]): string {
  if (!allergies.length) return "No known allergies.";
  return allergies
    .map((a) => {
      const reactions =
        a.reaction
          ?.flatMap(
            (r) =>
              r.manifestation?.map(
                (m) =>
                  `${conceptText(m)}${r.severity ? ` (${r.severity})` : ""}`,
              ) ?? [],
          )
          .join(", ") || "";
      const parts = [
        `- ${conceptText(a.code)}`,
        a.criticality ? `criticality: ${a.criticality}` : null,
        a.category?.length ? `category: ${a.category.join(", ")}` : null,
        reactions ? `reactions: ${reactions}` : null,
      ];
      return parts.filter(Boolean).join(" | ");
    })
    .join("\n");
}

function formatMedications(meds: FhirMedicationRequest[]): string {
  if (!meds.length) return "No active medications.";
  return meds
    .map((m) => {
      const name =
        conceptText(m.medicationCodeableConcept) ??
        m.medicationReference?.display ??
        "\u2014";
      const dosage = m.dosageInstruction?.[0]?.text ?? "";
      const parts = [
        `- ${name}`,
        m.status ? `(${m.status})` : null,
        dosage ? `\u2014 ${dosage}` : null,
      ];
      return parts.filter(Boolean).join(" ");
    })
    .join("\n");
}

function formatObservations(observations: FhirObservation[]): string {
  if (!observations.length) return "No recent vital signs.";
  return observations
    .map((o) => {
      let value = "";
      if (o.valueQuantity) {
        value = `${o.valueQuantity.value} ${o.valueQuantity.unit ?? ""}`.trim();
      } else if (o.valueString) {
        value = o.valueString;
      } else if (o.component?.length) {
        value = o.component
          .map(
            (c) =>
              `${conceptText(c.code)}: ${c.valueQuantity?.value ?? ""} ${c.valueQuantity?.unit ?? ""}`.trim(),
          )
          .join(", ");
      }
      const date = o.effectiveDateTime ?? o.effectivePeriod?.start ?? "";
      return `- ${conceptText(o.code)}: ${value}${date ? ` (${date})` : ""}`;
    })
    .join("\n");
}

function formatImmunizations(immunizations: FhirImmunization[]): string {
  if (!immunizations.length) return "No immunization records.";
  return immunizations
    .map((i) => {
      const date = i.occurrenceDateTime ?? i.occurrenceString ?? "";
      return `- ${conceptText(i.vaccineCode)}${date ? ` (${date})` : ""}`;
    })
    .join("\n");
}

function formatDiagnosticReports(reports: FhirDiagnosticReport[]): string {
  if (!reports.length) return "No diagnostic reports.";
  return reports
    .map((r) => {
      const date = r.effectiveDateTime ?? r.effectivePeriod?.start ?? "";
      const parts = [
        `- ${conceptText(r.code)}`,
        r.status ? `(${r.status})` : null,
        date ? `date: ${date}` : null,
        r.conclusion ? `\u2014 ${r.conclusion}` : null,
      ];
      return parts.filter(Boolean).join(" ");
    })
    .join("\n");
}

// ---- Main builder ----

/**
 * Fetch all FHIR resources for the authenticated patient in parallel
 * and return a compact text summary suitable for an LLM system prompt.
 */
export async function buildPatientContext(
  credentials: AuthCredentials,
): Promise<string> {
  const { accessToken, patientId } = credentials;

  const [
    patientResult,
    conditionsResult,
    allergiesResult,
    medicationsResult,
    observationsResult,
    immunizationsResult,
    diagnosticReportsResult,
  ] = await Promise.allSettled([
    fhirFetch<FhirPatient>(
      FHIR_ENDPOINTS.patient(patientId),
      accessToken,
    ),
    fhirFetch<FhirBundle<FhirCondition>>(
      FHIR_ENDPOINTS.conditions(patientId),
      accessToken,
    ),
    fhirFetch<FhirBundle<FhirAllergyIntolerance>>(
      FHIR_ENDPOINTS.allergies(patientId),
      accessToken,
    ),
    fhirFetch<FhirBundle<FhirMedicationRequest>>(
      FHIR_ENDPOINTS.medications(patientId),
      accessToken,
    ),
    fhirFetch<FhirBundle<FhirObservation>>(
      FHIR_ENDPOINTS.observations(patientId),
      accessToken,
    ),
    fhirFetch<FhirBundle<FhirImmunization>>(
      FHIR_ENDPOINTS.immunizations(patientId),
      accessToken,
    ),
    fhirFetch<FhirBundle<FhirDiagnosticReport>>(
      FHIR_ENDPOINTS.diagnosticReports(patientId),
      accessToken,
    ),
  ]);

  const sections: string[] = [];

  // Patient demographics
  if (patientResult.status === "fulfilled") {
    const patient = unwrap(patientResult.value);
    sections.push(
      `## Patient Demographics\n${patient ? formatPatient(patient) : "[Data not available]"}`,
    );
  } else {
    sections.push("## Patient Demographics\n[Data not available]");
  }

  // Conditions
  if (conditionsResult.status === "fulfilled") {
    const bundle = unwrap(conditionsResult.value);
    const conditions = bundle ? getBundleResources(bundle) : [];
    sections.push(`## Active Conditions\n${formatConditions(conditions)}`);
  } else {
    sections.push("## Active Conditions\n[Data not available]");
  }

  // Allergies
  if (allergiesResult.status === "fulfilled") {
    const bundle = unwrap(allergiesResult.value);
    const allergies = bundle ? getBundleResources(bundle) : [];
    sections.push(`## Allergies\n${formatAllergies(allergies)}`);
  } else {
    sections.push("## Allergies\n[Data not available]");
  }

  // Medications
  if (medicationsResult.status === "fulfilled") {
    const bundle = unwrap(medicationsResult.value);
    const meds = bundle ? getBundleResources(bundle) : [];
    sections.push(`## Current Medications\n${formatMedications(meds)}`);
  } else {
    sections.push("## Current Medications\n[Data not available]");
  }

  // Observations (vital signs)
  if (observationsResult.status === "fulfilled") {
    const bundle = unwrap(observationsResult.value);
    const observations = bundle ? getBundleResources(bundle) : [];
    sections.push(`## Recent Vital Signs\n${formatObservations(observations)}`);
  } else {
    sections.push("## Recent Vital Signs\n[Data not available]");
  }

  // Immunizations
  if (immunizationsResult.status === "fulfilled") {
    const bundle = unwrap(immunizationsResult.value);
    const immunizations = bundle ? getBundleResources(bundle) : [];
    sections.push(
      `## Immunizations\n${formatImmunizations(immunizations)}`,
    );
  } else {
    sections.push("## Immunizations\n[Data not available]");
  }

  // Diagnostic reports
  if (diagnosticReportsResult.status === "fulfilled") {
    const bundle = unwrap(diagnosticReportsResult.value);
    const reports = bundle ? getBundleResources(bundle) : [];
    sections.push(
      `## Diagnostic Reports\n${formatDiagnosticReports(reports)}`,
    );
  } else {
    sections.push("## Diagnostic Reports\n[Data not available]");
  }

  return sections.join("\n\n");
}
