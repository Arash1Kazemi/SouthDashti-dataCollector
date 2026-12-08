"use client";

import { useEffect, useState } from "react";
import { errorMessage, post, tokenStore } from "@/lib/api";
import { joinDraft } from "@/lib/draft";
import { REGION_LABELS } from "@/lib/labels";
import type { Contributor, Region } from "@/lib/types";

interface Props {
  onJoined: (contributor: Contributor) => void;
}

/**
 * The consent notice below. Its exact text is stored as this version in the API's consent_notices
 * table (backend migration VerbatimTextAndConsentVersion). Changing the wording needs a new version
 * there and here.
 */
const CONSENT_VERSION = "v1";

type Field = "nickname" | "region" | "native" | "consent";

// What to tell the contributor when a field is missing, in form order.
const MISSING: Record<Field, string> = {
  nickname: "یک نام مستعار بنویسید؛ مثلاً یک لقب یا اسم کوچک ساختگی.",
  region: "منطقه‌ای را انتخاب کنید که دشتی را آنجا یاد گرفته‌اید.",
  native: "بگویید دشتی زبان مادری‌تان است یا نه.",
  consent: "برای ثبت جمله‌ها باید با انتشار بی‌نام آن‌ها موافقت کنید.",
};
const ORDER: Field[] = ["nickname", "region", "native", "consent"];
// The control to focus when a field is missing (for radio groups, the first option).
const FOCUS_ID: Record<Field, string> = {
  nickname: "nickname",
  region: "region",
  native: "native-0",
  consent: "consent",
};

/** One-time introduction: the few profile answers we store, then straight to the first sentence. */
export function JoinForm({ onJoined }: Props) {
  // Only mounted in the browser (the contribute page starts in a loading state), so storage is readable here.
  const [initial] = useState(() => joinDraft.get());
  const [nickname, setNickname] = useState(initial?.nickname ?? "");
  const [region, setRegion] = useState<Region | "">((initial?.region as Region) ?? "");
  const [isNative, setIsNative] = useState<boolean | null>(initial?.isNative ?? null);
  const [consent, setConsent] = useState(initial?.consent ?? false);
  const [missing, setMissing] = useState<Set<Field>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Keep answers if the person leaves (guide, home) and comes back.
  useEffect(() => {
    joinDraft.set({ nickname, region, isNative, consent });
  }, [nickname, region, isNative, consent]);

  const filled: Record<Field, boolean> = {
    nickname: nickname.trim() !== "",
    region: region !== "",
    native: isNative !== null,
    consent,
  };

  // Clear a field's message as soon as it is answered.
  function answered(f: Field) {
    setMissing((m) => {
      if (!m.has(f)) return m;
      const next = new Set(m);
      next.delete(f);
      return next;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const empty = ORDER.filter((f) => !filled[f]);
    if (empty.length > 0) {
      setMissing(new Set(empty));
      document.getElementById(FOCUS_ID[empty[0]])?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await post<{ token: string; contributor: Contributor }>("/contributors", {
        nickname: nickname.trim(),
        region,
        isNative,
        consent,
        consentVersion: CONSENT_VERSION,
      });
      tokenStore.set(res.token);
      joinDraft.set(null);
      onJoined(res.contributor);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const err = (f: Field) =>
    missing.has(f) ? (
      <div className="field-error" id={`${f}-error`}>
        {MISSING[f]}
      </div>
    ) : null;
  const describedBy = (f: Field, hint?: string) =>
    [hint, missing.has(f) ? `${f}-error` : null].filter(Boolean).join(" ") || undefined;

  return (
    <form className="card" onSubmit={submit} noValidate>
      <h1>پیش از اولین جمله</h1>
      <p className="muted">چند سؤال کوتاه، فقط همین یک بار. نام واقعی، شماره یا ایمیل نمی‌خواهیم.</p>

      <div className="field">
        <label htmlFor="nickname">نام مستعار</label>
        <input
          id="nickname"
          type="text"
          value={nickname}
          maxLength={40}
          autoComplete="off"
          aria-invalid={missing.has("nickname") || undefined}
          aria-describedby={describedBy("nickname", "nickname-hint")}
          onChange={(e) => {
            setNickname(e.target.value);
            if (e.target.value.trim()) answered("nickname");
          }}
        />
        <div className="hint" id="nickname-hint">
          این نام ممکن است در فهرست فعال‌ترین‌ها به همه نشان داده شود؛ نام واقعی‌تان را ننویسید.
        </div>
        {err("nickname")}
      </div>

      <div className="field">
        <label htmlFor="region">دشتی را کجا یاد گرفته‌اید؟</label>
        <select
          id="region"
          value={region}
          aria-invalid={missing.has("region") || undefined}
          aria-describedby={describedBy("region", "region-hint")}
          onChange={(e) => {
            setRegion(e.target.value as Region);
            answered("region");
          }}
        >
          <option value="" disabled>
            انتخاب کنید…
          </option>
          {(Object.keys(REGION_LABELS) as Region[]).map((r) => (
            <option key={r} value={r}>
              {REGION_LABELS[r]}
            </option>
          ))}
        </select>
        <div className="hint" id="region-hint">
          جایی که دشتی را آنجا یاد گرفته‌اید، نه لزوماً جایی که الان زندگی می‌کنید. دشتی هر جا کمی
          فرق دارد و نمی‌خواهیم گویش‌ها قاطی شوند.
        </div>
        {err("region")}
      </div>

      <fieldset className="field" aria-describedby={describedBy("native")}>
        <legend className="label">دشتی زبان مادری‌تان است؟</legend>
        <div className="choices">
          <Choice
            id="native-0"
            name="native"
            checked={isNative === true}
            onChange={() => {
              setIsNative(true);
              answered("native");
            }}
            label="بله"
          />
          <Choice
            name="native"
            checked={isNative === false}
            onChange={() => {
              setIsNative(false);
              answered("native");
            }}
            label="نه، ولی بلدم"
          />
        </div>
        {err("native")}
      </fieldset>

      <div className="field">
        <div className="consent">
          <label className="checkbox">
            <input
              id="consent"
              type="checkbox"
              checked={consent}
              aria-invalid={missing.has("consent") || undefined}
              aria-describedby={describedBy("consent")}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (e.target.checked) answered("consent");
              }}
            />
            <span>
              موافقم جمله‌هایی که می‌نویسم <strong>بدون نام</strong> منتشر شوند و برای ساخت و آموزش
              یک <strong>هوش مصنوعی باز</strong> برای زبان دشتی به کار بروند.
            </span>
          </label>
        </div>
        {err("consent")}
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </div>
      )}

      <button type="submit" className="btn btn-primary btn-block btn-lg" style={{ marginTop: 24 }} disabled={busy}>
        {busy ? "یک لحظه…" : "رفتن به اولین جمله"}
      </button>
    </form>
  );
}

function Choice(props: {
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  id?: string;
}) {
  return (
    <label className="choice">
      <input id={props.id} type="radio" name={props.name} checked={props.checked} onChange={props.onChange} />
      <span>{props.label}</span>
    </label>
  );
}
