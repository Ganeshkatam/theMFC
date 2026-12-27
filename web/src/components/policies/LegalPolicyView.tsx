import React from "react";
import { AlertCircle } from "lucide-react";
import {
  PolicyPageShell,
  type POLICY_NAV_LINKS,
} from "@/components/policies/PolicyPageShell";
import {
  formatPolicyDate,
  readLegalPolicy,
  resolvePolicyText,
  type LegalPolicySlug,
} from "@/lib/policies";
import { readStore } from "@/lib/store";

export async function LegalPolicyView({
  slug,
  fallbackTitle,
  fallbackEyebrow,
  fallbackDescription,
}: {
  slug: LegalPolicySlug;
  fallbackTitle: string;
  fallbackEyebrow: string;
  fallbackDescription: string;
}) {
  const [store, policy] = await Promise.all([
    readStore(),
    readLegalPolicy(slug),
  ]);
  const { brand, branches } = store;
  const flagship = branches[0];
  const currentPath = `/${slug}` as (typeof POLICY_NAV_LINKS)[number]["href"];

  if (!policy) {
    return (
      <PolicyPageShell
        currentPath={currentPath}
        eyebrow={fallbackEyebrow}
        title={fallbackTitle}
        description={fallbackDescription}
        lastUpdated="Unavailable"
        brand={brand}
        flagship={flagship}
      >
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-[#F2C6B2] bg-[#FFF5F0] p-4 text-sm text-[#7A271A]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">This policy could not be loaded right now.</p>
            <p className="mt-1 text-[#8A3B2B]">
              Please refresh the page in a moment or contact Manikanta Food Court support below.
            </p>
          </div>
        </div>
      </PolicyPageShell>
    );
  }

  const sectionLinks = policy.sections.map((sec) => ({
    id: sec.id,
    label: sec.heading,
  }));

  return (
    <PolicyPageShell
      currentPath={currentPath}
      eyebrow={policy.eyebrow}
      title={policy.title}
      description={policy.summary}
      version={policy.version}
      effectiveDate={formatPolicyDate(policy.effectiveDate)}
      lastUpdated={formatPolicyDate(policy.lastUpdated)}
      brand={brand}
      flagship={flagship}
      sectionLinks={sectionLinks}
    >
      {policy.sections.map((section) => (
        <section
          key={section.id}
          id={section.id}
          aria-labelledby={`${section.id}-heading`}
          className="scroll-mt-24 space-y-3"
        >
          <h2
            id={`${section.id}-heading`}
            className="font-serif text-[22px] font-bold leading-snug text-[#241309] sm:text-[25px]"
          >
            {section.heading}
          </h2>

          {section.paragraphs?.map((paragraph, idx) => (
            <p key={`${section.id}-p-${idx}`} className="text-[#3D2E25]">
              {resolvePolicyText(paragraph, { brand, flagship })}
            </p>
          ))}

          {section.bullets && section.bullets.length > 0 && (
            <ul className="list-disc space-y-2 pl-5 text-[#3D2E25]">
              {section.bullets.map((item, idx) => (
                <li key={`${section.id}-b-${idx}`}>
                  {item.label ? (
                    <>
                      <strong className="text-[#241309]">{item.label}</strong>{" "}
                      {resolvePolicyText(item.text, { brand, flagship })}
                    </>
                  ) : (
                    resolvePolicyText(item.text, { brand, flagship })
                  )}
                </li>
              ))}
            </ul>
          )}

          {section.table && section.table.headers.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-[#EEDEC9] bg-white">
              <table className="w-full min-w-[520px] border-collapse text-left text-[13.5px]">
                <thead className="border-b border-[#EFE1D2] bg-[#FFF4E6] text-[12px] uppercase tracking-wider text-[#6E5643]">
                  <tr>
                    {section.table.headers.map((header) => (
                      <th key={header} className="px-4 py-3 font-bold">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3E7DA] text-[#3D2E25]">
                  {section.table.rows.map((row, rIdx) => (
                    <tr key={`${section.id}-r-${rIdx}`}>
                      {row.map((cell, cIdx) => (
                        <td
                          key={`${section.id}-r-${rIdx}-c-${cIdx}`}
                          className={
                            cIdx === 0
                              ? "px-4 py-3 font-medium text-[#241309]"
                              : "px-4 py-3"
                          }
                        >
                          {resolvePolicyText(cell, { brand, flagship })}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </PolicyPageShell>
  );
}
