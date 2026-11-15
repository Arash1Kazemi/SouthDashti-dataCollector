import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "راهنما | زبون دشتی" };

// Rules follow South-Dashti-dialect/docs/orthography_guide.md (sections 1–2).
// Undecided points there are marked TODO(Ash) here too; never fill them with
// made-up Dashti examples.
export default function GuidePage() {
  return (
    <article className="card prose">
      <h1>راهنمای نوشتن</h1>
      <p className="muted">چند تا نکتهٔ ساده که نوشته‌ها برای ساختن مدل بیشترین فایده رو داشته باشن.</p>

      <h2>همون‌طوری بنویس که حرف می‌زنی</h2>
      <ul>
        <li>دنبال «دشتی درست و کتابی» نباش؛ همون‌طوری بنویس که تو خونه یا با رفیقات می‌گی.</li>
        <li>کلمه‌به‌کلمه ترجمه نکن. معنی جمله مهمه، نه ترتیب کلمه‌ها.</li>
        <li>اگه دشتی‌ها یه چیز رو جور دیگه‌ای می‌گن، جور خودت رو بنویس.</li>
        <li>اگه یه کلمه تو دشتی همون کلمهٔ فارسیه، همون رو بنویس؛ مشکلی نیست.</li>
      </ul>

      <h2>املا</h2>
      <ul>
        <li>با الفبای فارسی بنویس، نه فینگلیش.</li>
        <li>«ی» و «ک» فارسی (کیبورد فارسی معمولی همین رو می‌زنه). سایت خودش «ي» و «ك» عربی رو درست می‌کنه.</li>
        <li>نیم‌فاصله رو مثل فارسی استفاده کن، مثلاً «می‌رم»، «خونه‌ها».</li>
        <li>اِعراب (زیر و زبر) فقط جایی که بدون اون کلمه اشتباه خونده می‌شه.</li>
      </ul>
      {/* TODO(Ash): spelling rules for sounds Persian doesn't have, verb prefixes and
          suffixes are still undecided in orthography_guide.md (sections 3–4). Once decided,
          add them here as <li> items with Dashti examples written by Ash. */}

      <h2>سؤال و جواب</h2>
      <ul>
        <li>هم سؤال و هم جواب رو به دشتی بنویس، انگار دو نفر دارن با هم حرف می‌زنن.</li>
        <li>اگه جواب فارسی با منطقهٔ شما جور نیست (مثلاً اسم یه جا)، می‌تونی جواب رو یه کم عوض کنی.</li>
      </ul>

      <h2>کی «رد کن» یا «تو دشتی این‌طوری نمی‌گن» بزنم؟</h2>
      <ul>
        <li>
          <strong>رد کن:</strong> مطمئن نیستی یا حوصله‌ش رو نداری. اشکالی نداره، جملهٔ بعدی میاد.
        </li>
        <li>
          <strong>تو دشتی این‌طوری نمی‌گن:</strong> خود جملهٔ فارسی برای یه دشتی‌زبون عجیب یا
          بی‌معنیه. این‌ها رو بعداً از بانک جمله‌ها برمی‌داریم.
        </li>
      </ul>

      <h2>بررسی</h2>
      <ul>
        <li>فقط نوشته‌های هم‌ولایتی‌هات رو می‌بینی، چون دشتی هر جا یه کم فرق داره.</li>
        <li>
          <strong>درسته:</strong> یه دشتی‌زبون از منطقهٔ تو همین‌طوری می‌گه، حتی اگه خودت یه کم فرق
          بگی.
        </li>
        <li>
          <strong>غلطه / درستش می‌کنم:</strong> معنی فرق می‌کنه، فارسیه نه دشتی، یا اصلاً این‌طوری
          گفته نمی‌شه. اگه می‌تونی، درستش کن؛ این خیلی کمک می‌کنه.
        </li>
      </ul>
      {/* TODO(Ash): add one or two real examples of a translation to mark «درسته» and one
          to mark «غلطه» (e.g. plain Persian, or changed meaning), written by Ash. */}

      <p style={{ marginTop: 24, marginBottom: 0 }}>
        <Link href="/contribute" className="btn btn-primary">
          بریم سراغ نوشتن
        </Link>
      </p>
    </article>
  );
}
