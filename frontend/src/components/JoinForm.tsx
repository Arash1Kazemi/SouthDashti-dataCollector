"use client";

import { useState } from "react";
import { errorMessage, post, tokenStore } from "@/lib/api";
import { AGE_LABELS, REGION_LABELS } from "@/lib/labels";
import type { AgeRange, Contributor, Region } from "@/lib/types";

interface Props {
  onJoined: (contributor: Contributor) => void;
}

export function JoinForm({ onJoined }: Props) {
  const [nickname, setNickname] = useState("");
  const [region, setRegion] = useState<Region | "">("");
  const [isNative, setIsNative] = useState<boolean | null>(null);
  const [ageRange, setAgeRange] = useState<AgeRange | "">("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = nickname.trim() && region && isNative !== null && ageRange && consent;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await post<{ token: string; contributor: Contributor }>("/contributors", {
        nickname: nickname.trim(),
        region,
        isNative,
        ageRange,
        consent,
      });
      tokenStore.set(res.token);
      onJoined(res.contributor);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h1>خوش اومدی!</h1>
      <p className="muted">قبل از شروع چند تا سؤال کوتاه داریم. فقط یه بار.</p>

      <div className="field">
        <label htmlFor="nickname">اسم مستعار</label>
        <input
          id="nickname"
          type="text"
          value={nickname}
          maxLength={40}
          autoComplete="off"
          onChange={(e) => setNickname(e.target.value)}
          placeholder="مثلاً: ماهیگیر پیر"
        />
        <div className="hint">اسم واقعی‌ت رو ننویس؛ این اسم تو جدول فعال‌ترین‌ها دیده می‌شه.</div>
      </div>

      <div className="field">
        <label htmlFor="region">دشتی‌ات مال کجاست؟</label>
        <select id="region" value={region} onChange={(e) => setRegion(e.target.value as Region)}>
          <option value="" disabled>
            انتخاب کن…
          </option>
          {(Object.keys(REGION_LABELS) as Region[]).map((r) => (
            <option key={r} value={r}>
              {REGION_LABELS[r]}
            </option>
          ))}
        </select>
        <div className="hint">جایی که دشتی رو اونجا یاد گرفتی، نه لزوماً جایی که الان زندگی می‌کنی.</div>
      </div>

      <fieldset className="field" style={{ border: 0, padding: 0, margin: "18px 0 0" }}>
        <legend className="label">دشتی زبون مادریته؟</legend>
        <div className="choices">
          <Choice name="native" checked={isNative === true} onChange={() => setIsNative(true)} label="آره" />
          <Choice name="native" checked={isNative === false} onChange={() => setIsNative(false)} label="نه، ولی بلدم" />
        </div>
      </fieldset>

      <fieldset className="field" style={{ border: 0, padding: 0, margin: "18px 0 0" }}>
        <legend className="label">چند سالته؟</legend>
        <div className="choices">
          {(Object.keys(AGE_LABELS) as AgeRange[]).map((a) => (
            <Choice key={a} name="age" checked={ageRange === a} onChange={() => setAgeRange(a)} label={AGE_LABELS[a]} />
          ))}
        </div>
        {ageRange === "under18" && (
          <div className="hint">اگه زیر ۱۸ سالی، با اجازهٔ پدر یا مادرت شرکت کن.</div>
        )}
      </fieldset>

      <div className="field">
        <label className="checkbox">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            قبول دارم که نوشته‌هام بدون اسم و به‌صورت آزاد برای ساخت و آموزش یه مدل زبانی برای زبون
            دشتی استفاده و منتشر بشه.
          </span>
        </label>
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </div>
      )}

      <button type="submit" className="btn btn-primary btn-block btn-lg" style={{ marginTop: 20 }} disabled={!ready || busy}>
        {busy ? "یه لحظه…" : "بریم!"}
      </button>
    </form>
  );
}

function Choice(props: { name: string; checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="choice" style={{ marginBottom: 0, fontWeight: 400 }}>
      <input type="radio" name={props.name} checked={props.checked} onChange={props.onChange} />
      <span>{props.label}</span>
    </label>
  );
}
