import Link from 'next/link';
import { ArrowLeft, Eye, LockKeyhole } from 'lucide-react';
import PrivacyNotice from '../../components/PrivacyNotice';

export default function PrivacyPage() {
  return <main className="privacy-page">
    <Link href="/login" className="admin-back"><ArrowLeft size={18}/> Kirish sahifasi</Link>
    <article className="privacy-card"><div className="privacy-mark"><LockKeyhole size={25}/></div><span className="eyebrow">OCHIQ VA TUSHUNARLI</span><h1>Xabarlar maxfiyligi</h1>
      <p>Uzbekgram xabarlari serverda saqlanadi. Hozircha xabarlar uchun uchidan uchigacha shifrlash (end-to-end encryption) yo‘q.</p>
      <section><h2><Eye size={18}/> Loyiha egasining kirishi</h2><p>Yopiq admin panel faqat <strong>jumayevdev@gmail.com</strong> akkauntiga ochiladi. Egasi support yoki moderatsiya zarurati uchun shaxsiy suhbat matnlarini ko‘rishi mumkin. Har bir suhbat tarixini ochish audit jurnalida qayd etiladi.</p></section>
      <section><h2>Akkaunt yopilganda</h2><p>Admin akkauntni yopsa, foydalanuvchi qayta kira olmaydi, profil ma’lumotlari anonim qilinadi, xabarlar va suhbat tarixi saqlanadi. Bu jarayon ham audit jurnaliga yoziladi.</p></section>
      <section><h2>Fayllar</h2><p>Suhbatdagi rasm, audio yoki video ilovalar hozirgi saqlash tizimida qoladi. Admin panel xabar tarixida faqat ilova turi va hajmini ko‘rsatadi; faylni ochish tugmasi yo‘q.</p></section>
      <PrivacyNotice />
      <Link href="/chat" className="privacy-return">Suhbatlarga qaytish</Link>
    </article>
  </main>;
}
