import Link from "next/link";
import { ProjectStats } from "@/components/ProjectStats";

export default function Home() {
  return (
    <div className="stack">
      <section className="hero">
        <span className="eyebrow">پروژهٔ دانشگاه خلیج فارس</span>
        <h1>به حفظ گویش دشتی کمک کنید</h1>
        <p>
          یک جملهٔ فارسی می‌بینید و آن را همان‌طور که در خانه به دشتی می‌گویید می‌نویسید. با این
          جمله‌ها یک هوش مصنوعی باز می‌سازیم که دشتی بفهمد و دشتی جواب بدهد.
        </p>
        <div className="hero-actions">
          <Link href="/contribute" className="btn btn-primary btn-lg">
            شروع نوشتن
          </Link>
          <Link href="/guide" className="btn btn-ghost btn-lg">
            راهنمای نوشتن
          </Link>
        </div>
      </section>

      <section className="card" aria-labelledby="how-title">
        <h2 id="how-title">چطور کار می‌کند؟</h2>
        <ol className="steps">
          <li>
            <div>
              <strong>یک نام مستعار بگذارید</strong>
              <span className="muted small">بدون نام واقعی، شماره یا ایمیل؛ فقط یک بار.</span>
            </div>
          </li>
          <li>
            <div>
              <strong>جمله را به دشتی خودتان بنویسید</strong>
              <span className="muted small">همان‌طور که در خانه حرف می‌زنید، نه کتابی.</span>
            </div>
          </li>
          <li>
            <div>
              <strong>نوشته‌های هم‌ولایتی‌ها را بررسی کنید</strong>
              <span className="muted small">اگر دشتی زبان مادری‌تان است.</span>
            </div>
          </li>
        </ol>
      </section>

      <ProjectStats />

      <section className="card note" aria-labelledby="privacy-title">
        <span className="note-icon" aria-hidden>
          🔒
        </span>
        <div>
          <h2 id="privacy-title">حریم خصوصی</h2>
          <p>
            فقط یک نام مستعار، منطقهٔ دشتی‌تان و اینکه دشتی زبان مادری‌تان است یا نه ذخیره
            می‌شود. جمله‌ها بدون نام منتشر می‌شوند و برای آموزش یک مدل زبانی باز به کار می‌روند.
          </p>
        </div>
      </section>
    </div>
  );
}
