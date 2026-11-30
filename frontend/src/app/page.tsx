import Link from "next/link";
import { ProjectStats } from "@/components/ProjectStats";

export default function Home() {
  return (
    <div className="stack">
      <section className="hero">
        <h1>به حفظ گویش دشتی کمک کنید</h1>
        <p>
          یک جملهٔ فارسی می‌بینید و آن را همان‌طور که در خانه به دشتی می‌گویید می‌نویسید. با این
          جمله‌ها یک هوش مصنوعی باز می‌سازیم که دشتی بفهمد و دشتی جواب بدهد.
        </p>
        <Link href="/contribute" className="btn btn-primary btn-lg btn-hero">
          شروع نوشتن
        </Link>
      </section>

      <ProjectStats />

      <section className="card">
        <h2>حریم خصوصی</h2>
        <p className="muted" style={{ marginBottom: 0 }}>
          نام واقعی، شماره یا ایمیل نمی‌خواهیم. فقط یک نام مستعار، منطقهٔ دشتی‌تان، اینکه دشتی
          زبان مادری‌تان است یا نه و بازهٔ سنی ذخیره می‌شود. جمله‌ها بدون نام منتشر می‌شوند و برای
          آموزش یک مدل زبانی باز به کار می‌روند.
        </p>
      </section>
    </div>
  );
}
