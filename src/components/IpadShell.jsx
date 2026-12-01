import React, { useState, useEffect, useId, useRef } from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock3,
  Globe2,
  LockKeyhole,
  LogOut,
  Monitor,
  UserRound,
  UsersRound,
  Wifi,
  WifiOff,
} from "lucide-react";
import PosMessageDialog from "./PosMessageDialog";
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES, translate } from "../utils/i18n";
import { env } from "../config/env";

export default function IpadShell({
  children,
  isOnline,
  onLogout,
  onLock,
  onSwitchStaff,
  userEmail,
  onOpenProfile,
  terminalContext,
  staffName,
  shiftStatus,
  onCurrentShift,
  lang = "en",
  setLang,
  enabledLanguages = SUPPORTED_LANGUAGES,
}) {
  const tr = (key, variables) => translate(lang, key, variables);
  const [confirmation, setConfirmation] = useState(null);
  const [time, setTime] = useState("");
  const [staffActionsOpen, setStaffActionsOpen] = useState(false);
  const staffActionsId = useId();
  const staffActionsRef = useRef(null);
  const staffTriggerRef = useRef(null);
  const adminWorkspace =
    globalThis.location?.pathname === "/admin" ||
    globalThis.location?.hash?.startsWith("#admin/");
  const hasStaffActions = Boolean(onOpenProfile || onSwitchStaff || onLogout);
  const displayName =
    staffName?.trim() || userEmail?.split("@")[0] || tr("profile");
  const initials = displayName
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join("")
    .toLocaleUpperCase();
  const hasTerminal = Boolean(terminalContext?.terminalId);
  const terminalName =
    terminalContext?.terminalName || terminalContext?.terminalCode;
  const showTerminalCode =
    terminalContext?.terminalCode &&
    terminalName?.toLocaleLowerCase() !==
      terminalContext.terminalCode.toLocaleLowerCase();
  const shiftOpen = shiftStatus?.toUpperCase() === "OPEN";
  const shiftLabels = {
    OPEN: "shellShiftOpen",
    CLOSED: "shellShiftClosed",
    "NO OPEN SHIFT": "shellNoOpenShift",
    "STAFF SESSION ACTIVE": "shellStaffActive",
  };
  const shiftLabel = shiftStatus
    ? shiftLabels[shiftStatus.toUpperCase()]
      ? tr(shiftLabels[shiftStatus.toUpperCase()])
      : shiftStatus
    : "";
  const ConnectionIcon = isOnline ? Wifi : WifiOff;

  useEffect(() => {
    const updateTime = () =>
      setTime(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    updateTime();
    const timer = setInterval(updateTime, 10000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!staffActionsOpen) return;
    const dismissOutside = (event) => {
      if (!staffActionsRef.current?.contains(event.target))
        setStaffActionsOpen(false);
    };
    const dismissEscape = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setStaffActionsOpen(false);
      staffTriggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissEscape);
    };
  }, [staffActionsOpen]);

  const staffAction = (action) => {
    setStaffActionsOpen(false);
    staffTriggerRef.current?.focus();
    action();
  };

  return (
    <div className="pos-viewport h-dvh w-full overflow-hidden text-slate-900">
      <div
        className={`pos-workspace ${adminWorkspace ? "pos-admin-workspace" : ""} flex h-full w-full min-h-0 flex-col overflow-hidden bg-[#F5F6F8] text-[#18181B]`}
      >
        <header
          aria-label={tr("shellWorkspace")}
          className={`pos-workspace-toolbar pos-session-header ${adminWorkspace ? "admin-context-toolbar" : ""}`}
        >
          <div className="pos-header-inner">
            <div className="pos-header-context">
              <span className="pos-header-terminal-icon" aria-hidden="true">
                <Monitor size={20} strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <div className="pos-header-title">
                  <p
                    className="pos-header-branch"
                    title={terminalContext?.branchName}
                  >
                    {hasTerminal
                      ? terminalContext.branchName
                      : tr("shellRestaurantPos")}
                  </p>
                  <span className="pos-header-environment">{env.appEnv}</span>
                </div>
                <div className="pos-header-location">
                  {hasTerminal && (
                    <>
                      <span
                        className="pos-header-terminal"
                        title={[
                          terminalName,
                          showTerminalCode && terminalContext.terminalCode,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      >
                        {terminalName}
                        {showTerminalCode && (
                          <span className="pos-header-terminal-code">
                            {terminalContext.terminalCode}
                          </span>
                        )}
                      </span>
                      <span aria-hidden="true" className="pos-header-dot" />
                    </>
                  )}
                  <span
                    role="status"
                    className={`pos-header-connection ${isOnline ? "is-online" : "is-offline"}`}
                  >
                    <ConnectionIcon size={13} aria-hidden="true" />
                    {isOnline ? tr("onlineStatus") : tr("offlineStatus")}
                  </span>
                </div>
              </div>
            </div>

            <div className="pos-header-controls">
              <div className="pos-header-clock">
                <time>{time}</time>
              </div>
              {onCurrentShift && (
                <button
                  type="button"
                  aria-label={tr("shellCurrentShift")}
                  onClick={onCurrentShift}
                  className="pos-header-shift"
                >
                  <Clock3 size={18} aria-hidden="true" />
                  <span>{tr("shellCurrentShift")}</span>
                  {shiftLabel && (
                    <span
                      className={`pos-header-shift-status ${shiftOpen ? "is-open" : ""}`}
                    >
                      {shiftLabel}
                    </span>
                  )}
                </button>
              )}
              {onLock && (
                <button
                  type="button"
                  onClick={onLock}
                  aria-label={tr("lockTerminal")}
                  title={tr("lockTerminal")}
                  className="pos-header-lock"
                >
                  <LockKeyhole size={18} aria-hidden="true" />
                </button>
              )}
              {setLang && (
                <div className="pos-header-language">
                  <Globe2 size={16} aria-hidden="true" />
                  <select
                    aria-label={tr("shellLanguage")}
                    value={lang}
                    onChange={(event) => setLang(event.target.value)}
                  >
                    {SUPPORTED_LANGUAGES.filter((code) =>
                      enabledLanguages.includes(code),
                    ).map((code) => (
                      <option key={code} value={code}>
                        {code === "ms" ? "Melayu" : LANGUAGE_LABELS[code]}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} aria-hidden="true" />
                </div>
              )}
            </div>

            {hasStaffActions && (
              <div
                ref={staffActionsRef}
                className="pos-staff-actions"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget))
                    setStaffActionsOpen(false);
                }}
              >
                <button
                  ref={staffTriggerRef}
                  type="button"
                  className="pos-staff-trigger"
                  aria-label={tr("shellStaffMenu", { name: displayName })}
                  aria-expanded={staffActionsOpen}
                  aria-controls={staffActionsId}
                  onClick={() => setStaffActionsOpen((open) => !open)}
                >
                  <span className="pos-staff-avatar" aria-hidden="true">
                    {initials}
                  </span>
                  <span className="pos-staff-name">{displayName}</span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={staffActionsOpen ? "rotate-180" : ""}
                  />
                </button>
                {staffActionsOpen && (
                  <div
                    id={staffActionsId}
                    className="pos-staff-popover"
                    role="region"
                    aria-label={tr("shellStaffActions")}
                  >
                    <div className="pos-staff-popover-heading">
                      <span className="pos-staff-avatar" aria-hidden="true">
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold">{displayName}</p>
                        <p className="truncate text-xs text-slate-500">
                          {userEmail || tr("shellStaffAccount")}
                        </p>
                      </div>
                    </div>
                    {onOpenProfile && (
                      <button
                        type="button"
                        aria-label={tr("profile")}
                        onClick={() => staffAction(onOpenProfile)}
                      >
                        <UserRound size={18} aria-hidden="true" />
                        <span>
                          {tr("profile")}
                          <small>{tr("shellProfileHelp")}</small>
                        </span>
                        <ChevronRight size={15} aria-hidden="true" />
                      </button>
                    )}
                    {onSwitchStaff && (
                      <button
                        type="button"
                        aria-label={tr("shellSwitchStaff")}
                        onClick={() =>
                          staffAction(() =>
                            setConfirmation({
                              title: "Switch staff?",
                              message:
                                "Any unsent order changes may be discarded. Continue to staff sign-in?",
                              confirmLabel: "Switch staff",
                              action: onSwitchStaff,
                            }),
                          )
                        }
                      >
                        <UsersRound size={18} aria-hidden="true" />
                        <span>
                          {tr("shellSwitchStaff")}
                          <small>{tr("shellSwitchHelp")}</small>
                        </span>
                        <ChevronRight size={15} aria-hidden="true" />
                      </button>
                    )}
                    {onLogout && (
                      <div className="pos-staff-signout">
                        <button
                          type="button"
                          aria-label={tr("logout")}
                          onClick={() =>
                            staffAction(() =>
                              setConfirmation({
                                title: "Sign out?",
                                message:
                                  "Any unsent order changes may be discarded. Are you sure you want to sign out?",
                                confirmLabel: "Sign out",
                                action: onLogout,
                              }),
                            )
                          }
                        >
                          <LogOut size={18} aria-hidden="true" />
                          <span>{tr("signOut")}</span>
                        </button>
                      </div>
                    )}
                    {!onCurrentShift && shiftLabel && (
                      <p className="pos-staff-session-status">{shiftLabel}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <div className="min-h-0 flex-1 relative overflow-hidden flex flex-col bg-[#F8F9FA]">
          {children}
          {confirmation && (
            <PosMessageDialog
              {...confirmation}
              onConfirm={confirmation.action}
              onClose={() => setConfirmation(null)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
