import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getSystemSettings,
  saveSystemSettings,
  uploadSystemLogo,
} from "../services/systemSettings.service";
import type { SystemSettings } from "../types/systemSettings";
import {
  buildSettingsSectionRequest,
  isSettingsSectionDirty,
  reconcileSavedSettingsDraft,
  resetSettingsSection,
} from "../utils/systemSettings.sections";

type SettingField = keyof SystemSettings;
const clone = <T>(value: T): T => structuredClone(value);

export function useSystemSettings() {
  const [data, setData] = useState<SystemSettings | null>(null);
  const [draft, setDraft] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const dirty = useMemo(
    () =>
      Boolean(data && draft && JSON.stringify(data) !== JSON.stringify(draft)),
    [data, draft],
  );
  const isDirty = useCallback(
    (fields: readonly SettingField[]) =>
      isSettingsSectionDirty(data, draft, fields),
    [data, draft],
  );

  const generation = useRef(0),
    pending = useRef(false);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const result = await getSystemSettings();
      if (request !== generation.current) return;
      if (result.error || !result.data)
        throw result.error || new Error("Unable to load settings.");
      setData(result.data);
      setDraft(clone(result.data));
    } catch (cause) {
      if (request === generation.current)
        setError(
          cause instanceof Error ? cause.message : "Unable to load settings.",
        );
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const requests = generation;
    void load();
    return () => {
      requests.current++;
    };
  }, [load]);
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const navigate = (e: Event) => {
      if (
        dirty &&
        !window.confirm("You have unsaved changes. Discard changes?")
      )
        e.preventDefault();
    };
    window.addEventListener("beforeunload", before);
    window.addEventListener("before-admin-navigate", navigate);
    return () => {
      window.removeEventListener("beforeunload", before);
      window.removeEventListener("before-admin-navigate", navigate);
    };
  }, [dirty]);

  const save = async (fields: readonly SettingField[], label = "Settings") => {
    if (
      pending.current ||
      !draft ||
      !data ||
      !draft.canEdit ||
      !fields.length ||
      !isDirty(fields)
    )
      return;
    if (!window.confirm(`Save changes in ${label}?`)) return;
    const request = buildSettingsSectionRequest(
      data,
      draft,
      fields,
    ) as SystemSettings;
    pending.current = true;
    setSaving(true);
    setError("");
    setMessage("");
    const requestGeneration = generation.current;
    try {
      const result = await saveSystemSettings(request);
      if (requestGeneration !== generation.current) return;
      if (result.error || !result.data) {
        setError(result.error?.message || `Unable to save ${label} settings.`);
        return;
      }
      if (
        !Number.isSafeInteger(result.data.revision) ||
        result.data.revision <= data.revision
      ) {
        setError(
          "The server did not confirm a saved configuration revision. Reload before retrying.",
        );
        return;
      }
      const saved = result.data;
      setData(saved);
      setDraft((current) =>
        current
          ? (reconcileSavedSettingsDraft(
              current,
              saved,
              fields,
            ) as SystemSettings)
          : clone(saved),
      );
      setMessage(`${label} settings saved successfully.`);
      window.dispatchEvent(new CustomEvent("pos-settings-updated"));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save settings.",
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  const reset = (fields?: readonly SettingField[]) => {
    if (!data) return;
    setDraft((current) =>
      current && fields
        ? (resetSettingsSection(current, data, fields) as SystemSettings)
        : clone(data),
    );
    setError("");
    setMessage("");
  };
  const uploadLogo = async (file: File) => {
    const result = await uploadSystemLogo(file);
    if (result.error || !result.data) {
      setError(result.error?.message || "Logo upload failed.");
      return;
    }
    setDraft((current) =>
      current
        ? { ...current, logoPath: result.data.path, logoUrl: result.data.url }
        : current,
    );
  };
  return {
    data,
    draft,
    setDraft,
    loading,
    saving,
    error,
    message,
    dirty,
    isDirty,
    load,
    save,
    uploadLogo,
    reset,
  };
}
