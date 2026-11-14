import Link from "next/link";
import { StatsPanel } from "@/components/StatsPanel";

export default function Home() {
  return (
    <div className="stack">
      <section className="hero">
        <h1>زبون دشتی رو با هم زنده نگه داریم</h1>
        <p>
          داریم یه هوش مصنوعی می‌سازیم که دشتی بفهمه و دشتی جواب بده. برای این کار به تو نیاز داریم:
          جمله‌های فارسی رو همونطوری که تو خونه‌تون حرف می‌زنید، به دشتی بنویس.
        </p>
        <Link href="/contribute" className="btn btn-primary btn-lg">
          شروع کنیم
        </Link>
      </section>

      <section className="card">
        <h2>چطوری کار می‌کنه؟</h2>
        <ol className="steps">
          <li>
            <div>
              <strong>یه اسم مستعار بذار.</strong>
              <div className="muted small">اسم واقعی، شماره یا ایمیل نمی‌خوایم.</div>
            </div>
          </li>
          <li>
            <div>
              <strong>جملهٔ فارسی رو به دشتی بنویس.</strong>
              <div className="muted small">
                گاهی یه جمله، گاهی یه سؤال و جوابش. هر وقت خسته شدی ول کن، هر وقت خواستی برگرد.
              </div>
            </div>
          </li>
          <li>
            <div>
              <strong>نوشته‌های هم‌ولایتی‌هات رو بررسی کن.</strong>
              <div className="muted small">اگه درسته تأیید کن، اگه نه درستش کن.</div>
            </div>
          </li>
        </ol>
      </section>

      <StatsPanel />

      <section className="card">
        <h2>حریم خصوصی</h2>
        <p className="muted" style={{ marginBottom: 0 }}>
          فقط اسم مستعار، اینکه اهل کجایی، اینکه دشتی زبون مادریته یا نه، و بازهٔ سنی‌ت ذخیره
          می‌شه. نوشته‌هات بدون اسم برای آموزش یه مدل زبانی باز استفاده می‌شن. منطقه رو می‌پرسیم
          چون دشتی هر جا یه کم فرق داره و نمی‌خوایم گویش‌ها قاطی بشن.
        </p>
      </section>
    </div>
  );
}
