import Link from 'next/link';
import { user } from '../lib/auth';
import styles from './home.module.css';

const categories = [
  { title: 'Портретная', style: 'Портрет', image: 'portrait' },
  { title: 'Свадебная', style: 'Свадебная', image: 'wedding' },
  { title: 'Семейная', style: 'Семейная', image: 'family' },
  { title: 'Love Story', style: 'Love Story', image: 'couple' },
];
const steps = [
  ['Выбери фотографа', 'Сравни портфолио, стоимость услуг и отзывы.'],
  ['Забронируй время', 'Выбери услугу и свободный слот в расписании.'],
  ['Сохрани момент', 'Встреться с фотографом и наслаждайся съёмкой.'],
];

export default async function Home() {
  const u = await user();
  const photographerHref = u?.role === 'PHOTOGRAPHER' ? '/dashboard' : u ? '/dashboard' : '/register?role=PHOTOGRAPHER';
  return <div className={styles.home} data-home-landing>
    <section className={styles.hero}>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>● Москва / фотосъёмки</p>
        <h1>Твой момент.<br/>Твой <span>фотограф.</span></h1>
        <p className={styles.lead}>От спонтанных портретов до важных событий. Найди близкий тебе стиль и забронируй время для своей истории.</p>
        <form action="/photographers" method="get" className={styles.search}>
          <label className={styles.searchLabel}>Поиск фотографа<input name="q" placeholder="Имя, жанр или услуга" /></label>
          <button type="submit">Найти <span aria-hidden="true">↗</span></button>
        </form>
        <Link className={styles.textLink} href="/photographers">Смотреть всех фотографов →</Link>
      </div>
      <div className={styles.collage} aria-hidden="true">
        <div className={`${styles.picture} ${styles.heroPortrait}`}><span>01 / Портрет</span></div>
        <div className={`${styles.picture} ${styles.heroCouple}`}><span>02 / Истории</span></div>
        <div className={styles.orangeTile}>Лови<br/>момент<span>!</span></div>
      </div>
    </section>
    <div className={styles.benefits}>{['Портфолио и отзывы','Выбор по стилю и бюджету','Удобное бронирование'].map(t => <div key={t}><span aria-hidden="true">✳</span>{t}</div>)}</div>
    <section className={styles.section}>
      <div className={styles.sectionHead}><div><p className={styles.eyebrow}>Найди свой стиль</p><h2>Что будем снимать?</h2></div><Link className={styles.textLink} href="/photographers">Весь каталог ↗</Link></div>
      <div className={styles.categories}>{categories.map((c,i) => <Link key={c.style} href={{pathname:'/photographers',query:{style:c.style}}} className={styles.category}><div className={styles.categoryImage} style={{backgroundImage:`linear-gradient(180deg,transparent 55%,rgba(0,0,0,.35)),url('/images/home/${c.image}.jpg')`}}><span>0{i+1}</span></div><div className={styles.categoryTitle}>{c.title}<span aria-hidden="true">↗</span></div></Link>)}</div>
    </section>
    <section className={styles.section}>
      <p className={styles.eyebrow}>Как это работает</p><h2>Три шага до твоих кадров.</h2>
      <div className={styles.steps}>{steps.map(([title,desc],i)=><article key={title}><span className={styles.stepNumber}>0{i+1}.</span><h3>{title}</h3><p>{desc}</p></article>)}</div>
    </section>
    <section className={styles.creator}>
      <div><p className={styles.eyebrow}>Для фотографов</p><h2>Твой талант.<br/>Твои возможности.</h2><p>Создавай портфолио, управляй расписанием и получай заказы. Free — бесплатно, Pro — 399 ₽ в месяц (тестовый режим).</p>{(!u || u.role === 'PHOTOGRAPHER') ? <Link className={styles.cta} href={photographerHref}>{u ? 'Открыть кабинет' : 'Стать фотографом'} ↗</Link> : <p className={styles.note}>Ты вошёл как заказчик. Для работы фотографом нужна отдельная учётная запись.</p>}</div>
      <div className={styles.creatorImage} aria-hidden="true"/>
    </section>
    <p className={styles.notice}>Учебный MVP · Платежи тестовые · Не вводите реальные персональные данные.</p>
  </div>;
}
