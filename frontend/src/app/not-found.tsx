import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card center">
      <h1>این صفحه پیدا نشد</h1>
      <p className="muted">شاید آدرس رو اشتباه زدی.</p>
      <Link href="/" className="btn btn-primary">
        برگرد خونه
      </Link>
    </div>
  );
}
