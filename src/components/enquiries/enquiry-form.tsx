"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, Send } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextInput } from "@/components/ui/form-controls";
import { INDIAN_STATES_AND_UTS } from "@/lib/india-states";
import type { EnquirySubmissionResultDTO, EnquiryTypeValue } from "@/types/content";

interface EnquiryFormProps {
  enquiryType: EnquiryTypeValue;
  heading: string;
  description: string;
  submitLabel?: string;
}

const TYPE_META: Record<
  EnquiryTypeValue,
  {
    showLocation: boolean;
    companyLabel?: string;
    companyPlaceholder?: string;
    subjectLabel: string;
    subjectPlaceholder: string;
    messagePlaceholder: string;
  }
> = {
  GENERAL: {
    showLocation: false,
    subjectLabel: "Subject (optional)",
    subjectPlaceholder: "Product question, order assistance, or feedback",
    messagePlaceholder: "Share your question or how our team can help you…",
  },
  DEALERSHIP: {
    showLocation: true,
    companyLabel: "Business / Firm Name & Distribution Experience",
    companyPlaceholder: "e.g., Herbal Wellness Distributors — 4 years in Madhya Pradesh",
    subjectLabel: "Preferred Territory or District",
    subjectPlaceholder: "e.g., Narsinghpur / Jabalpur region",
    messagePlaceholder:
      "Tell us about your retail or distribution network, territory interest, and estimated reach…",
  },
  NETWORK_MARKETING: {
    showLocation: true,
    companyLabel: "Background / Experience (optional)",
    companyPlaceholder: "e.g., Wellness sales or direct-selling experience",
    subjectLabel: "Area of Interest",
    subjectPlaceholder: "e.g., Regional partnership enquiry",
    messagePlaceholder:
      "Share your background, city/region, and questions about partnering with SASA Ayurveda…",
  },
  CAREER: {
    showLocation: true,
    companyLabel: "Role of Interest & Experience Summary",
    companyPlaceholder: "e.g., Field Sales Executive — 3 years experience",
    subjectLabel: "Department / Position",
    subjectPlaceholder: "e.g., Customer Support, Sales, Operations",
    messagePlaceholder:
      "Briefly describe your background, skills, and availability. Please do not include confidential identification numbers.",
  },
};

export function EnquiryForm({
  enquiryType,
  heading,
  description,
  submitLabel = "Submit Enquiry",
}: EnquiryFormProps) {
  const cfg = TYPE_META[enquiryType];
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [companyOrExperience, setCompanyOrExperience] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [website, setWebsite] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submitted, setSubmitted] = useState<EnquirySubmissionResultDTO | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/v1/enquiries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          enquiryType,
          fullName,
          email,
          phone,
          city: city.trim() || undefined,
          state: state.trim() || undefined,
          companyOrExperience: companyOrExperience.trim() || undefined,
          subject: subject.trim() || undefined,
          message,
          consentAccepted,
          website,
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        data?: EnquirySubmissionResultDTO;
        error?: { message?: string; fieldErrors?: Record<string, string[]> };
      };

      if (res.ok && json.success && json.data) {
        setSubmitted(json.data);
        return;
      }

      setErrorMessage(
        json.error?.message ?? "Could not submit your enquiry. Please check the form and try again.",
      );
      if (json.error?.fieldErrors) {
        setFieldErrors(json.error.fieldErrors);
      }
    } catch {
      setErrorMessage("A network error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div
        data-testid="enquiry-confirmation"
        className="rounded-[12px] border border-[#9EC9AF] bg-[#EDF7F1] p-6 sm:p-8"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#1D643D]" aria-hidden="true" />
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#1D643D]">
              Enquiry Recorded
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#144A2C]">
              Thank you for contacting SASA Ayurveda
            </h2>
            <p className="text-sm leading-relaxed text-[#1D643D]">
              {submitted.message}
            </p>
            <p className="pt-1 text-sm font-medium text-[#144A2C]">
              Reference ID:{" "}
              <span data-testid="enquiry-reference-id" className="font-mono font-semibold">
                {submitted.referenceId}
              </span>
            </p>
            <div className="pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSubmitted(null);
                  setFullName("");
                  setEmail("");
                  setPhone("");
                  setCity("");
                  setState("");
                  setCompanyOrExperience("");
                  setSubject("");
                  setMessage("");
                  setConsentAccepted(false);
                }}
              >
                Send another enquiry
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[12px] border border-[#E4DCC8] bg-white p-6 shadow-[0_2px_10px_rgba(18,55,42,0.05)] sm:p-8">
      <div className="mb-6 space-y-1.5">
        <h2 className="font-serif text-2xl font-semibold text-[#12372A]">
          {heading}
        </h2>
        <p className="text-sm leading-relaxed text-[#4F584F]">{description}</p>
      </div>

      {errorMessage && (
        <Alert variant="error" className="mb-5">
          {errorMessage}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Honeypot anti-spam trap (hidden from real visitors & assistive tech) */}
        <div className="visually-hidden" aria-hidden="true">
          <label htmlFor={`website-${enquiryType}`}>Leave this field empty</label>
          <input
            id={`website-${enquiryType}`}
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <TextInput
          label="Full Name"
          name="fullName"
          autoComplete="name"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Your full name"
          error={fieldErrors.fullName?.[0]}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label="Email Address"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            error={fieldErrors.email?.[0]}
          />
          <TextInput
            label="Mobile Number"
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 9876543210"
            error={fieldErrors.phone?.[0]}
          />
        </div>

        {cfg.showLocation && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="City / Town"
              name="city"
              autoComplete="address-level2"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g., Bhopal, Kareli, Indore"
              error={fieldErrors.city?.[0]}
            />
            <SelectField
              label="State / Union Territory"
              name="state"
              autoComplete="address-level1"
              value={state}
              onChange={(e) => setState(e.target.value)}
              error={fieldErrors.state?.[0]}
            >
              <option value="">Select state (optional)</option>
              {INDIAN_STATES_AND_UTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </SelectField>
          </div>
        )}

        {cfg.companyLabel && (
          <TextInput
            label={cfg.companyLabel}
            name="companyOrExperience"
            value={companyOrExperience}
            onChange={(e) => setCompanyOrExperience(e.target.value)}
            placeholder={cfg.companyPlaceholder}
            error={fieldErrors.companyOrExperience?.[0]}
          />
        )}

        <TextInput
          label={cfg.subjectLabel}
          name="subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder={cfg.subjectPlaceholder}
          error={fieldErrors.subject?.[0]}
        />

        <TextAreaField
          label="Message"
          name="message"
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={cfg.messagePlaceholder}
          error={fieldErrors.message?.[0]}
        />

        <div className="space-y-1">
          <label className="flex items-start gap-2.5 text-sm text-[#2F372F] cursor-pointer">
            <input
              type="checkbox"
              name="consentAccepted"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              required
              className="mt-1 h-4 w-4 rounded border-[#7E857D] accent-[#12372A]"
            />
            <span>
              I agree that SASA Ayurveda may contact me using these details to respond to my
              enquiry, in line with our{" "}
              <Link
                href="/privacy-policy"
                className="font-medium text-[#12372A] underline decoration-[#C6A15B] underline-offset-4"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          {fieldErrors.consentAccepted?.[0] && (
            <p role="alert" className="text-xs font-medium text-[#8F1919]">
              {fieldErrors.consentAccepted[0]}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          className="w-full sm:w-auto"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {submitLabel}
        </Button>
      </form>
    </div>
  );
}
