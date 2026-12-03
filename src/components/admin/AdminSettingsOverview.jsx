import React from "react";
import SetupNextSteps from "./SetupNextSteps";
import {
  Building2, CreditCard, Printer, Settings2, ShieldCheck,
  UserRound, Monitor, Store, ClipboardList, Activity, Plug,
} from "lucide-react";

export default function AdminSettingsOverview({ canOpen, onNavigate, isCompanyOwner = false }) {
  const groups = [
    {
      title: "Company & Business Profile",
      entries: [
        ["Company profile", "Company identity, contact details, regional defaults and receipt branding.", Building2, "company"],
      ],
    },
    {
      title: "Branch Configuration",
      entries: [
        ["Branches", "Branch details, operating hours, tax, charges and branch preferences.", Store, "branches"],
      ],
    },
    {
      title: "POS Terminal & Devices",
      entries: [
        ["Terminals", "Register terminals, manage activation and assign devices to branches.", Monitor, "terminals"],
      ],
    },
    {
      title: "Operations & Ordering",
      entries: [
        ["Order numbering", "Review platform numbering preferences.", ClipboardList, "system-administration", { tab: "Numbering" }],
        ["Tables", "Manage tables and areas by branch.", Store, "tables"],
      ],
    },
    {
      title: "Receipt & Printing",
      entries: [
        ["Company receipt settings", "Manage company receipt details and branding.", Building2, "company"],
        ["Branch receipt settings", "Manage receipt settings for a branch.", Store, "branches"],
        ["Printers", "Review platform printer and kitchen routing settings.", Printer, "system-administration", { tab: "Printer" }],
      ],
    },
    {
      title: "Payment & Financial Preferences",
      entries: [
        ["Payment methods", "Review platform payment methods and providers.", CreditCard, "payment-providers"],
        ["Branch tax & charges", "Configure tax and service charges for a branch.", Settings2, "branches"],
      ],
    },
    {
      title: "Security & Access",
      entries: [
        ["Staff", "Manage staff accounts and branch access.", UserRound, "users"],
        ["Roles and permissions", "Manage company roles and their permissions.", ShieldCheck, "roles"],
        ["My profile", "Manage your personal account details.", UserRound, "profile"],
      ],
    },
    {
      title: "Integrations & System",
      entries: [
        ["Platform preferences", "Review platform-wide settings and configuration.", Settings2, "system-administration"],
        ["Integrations", "Review available integration configuration.", Plug, "system-administration", { tab: "Integrations" }],
        ["System health", "View available health checks and application information.", Activity, "system-health"],
      ],
    },
  ];
  const visibleGroups = groups
    .map(group => ({ ...group, entries: group.entries.filter(([, , , route]) => canOpen(route)) }))
    .filter(group => group.entries.length > 0);

  return (
    <section className="admin-settings-overview">
      <header className="admin-page-heading">
        <div>
          <h1>Settings</h1>
          <p>Manage company, branch, terminal and system configuration.</p>
        </div>
      </header>
      <section aria-label="Configuration ownership" className="mb-7 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-black text-slate-900">Company, branch and terminal setup</h2>
        <p className="mt-1 text-sm text-slate-600">Set up the company first, then its branches and the terminals assigned to each branch. Platform preferences are managed separately.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            ["Company profile", "company"],
            ["Branch settings", "branches"],
            ["Terminal management", "terminals"],
          ].filter(([, route]) => canOpen(route)).map(([label, route]) => (
            <button key={route} type="button" onClick={() => onNavigate(route)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50">{label}</button>
          ))}
        </div>
      </section>
      {(isCompanyOwner || (canOpen("branches") && canOpen("system-administration"))) && (
        <details className="mb-7">
          <summary className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-3 font-bold text-slate-900">Business setup guide</summary>
          <div className="mt-3"><SetupNextSteps canOpen={canOpen} onNavigate={onNavigate} /></div>
        </details>
      )}
      <div className="space-y-7">
        {visibleGroups.map(group => (
          <section key={group.title} aria-label={group.title}>
            <h2 className="mb-3 text-lg font-black text-slate-900">{group.title}</h2>
            <div className="admin-settings-grid">
              {group.entries.map(([label, description, Icon, route, filters]) => (
                <button key={label} type="button" className="admin-settings-tile" onClick={() => onNavigate(route, filters)}>
                  <Icon size={22} aria-hidden="true" />
                  <span><strong>{label}</strong><small>{description}</small></span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
